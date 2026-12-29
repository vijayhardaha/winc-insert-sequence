/**
 * A JSON object with unknown property values.
 *
 * @property {unknown} [key] - Any property received from or sent to Winc.
 */
export interface JsonObject {
  [key: string]: unknown;
}

/**
 * Minimal Winc JSON-RPC client operations used by plugin actions.
 */
export interface RpcClient {
  /**
   * Sends a request and waits for its matching response.
   *
   * @param {string} method JSON-RPC method name.
   * @param {JsonObject} params Request parameters.
   *
   * @returns {Promise<unknown>} The result field of the response.
   */
  request(method: string, params: JsonObject): Promise<unknown>;
  /**
   * Sends a JSON-RPC notification without waiting for a response.
   *
   * @param {string} method JSON-RPC method name.
   * @param {JsonObject} params Notification parameters.
   */
  notify(method: string, params: JsonObject): void;
}

/**
 * Checks whether a value is a non-array object.
 *
 * @param {unknown} value Value to inspect.
 *
 * @returns {value is JsonObject} Whether the value is a JSON object.
 */
export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads the Content-Length value from message headers.
 *
 * @param {string} header Raw header block.
 *
 * @returns {number} Frame body length in bytes.
 *
 * @throws {Error} When the Content-Length header is missing or invalid.
 */
function readContentLength(header: string): number {
  const lengthHeader = header
    .split(/\r?\n/)
    .find((line) => line.slice(0, line.indexOf(':')).toLowerCase() === 'content-length');
  const length =
    lengthHeader === undefined ? Number.NaN : Number(lengthHeader.slice(lengthHeader.indexOf(':') + 1).trim());

  if (!Number.isSafeInteger(length) || length < 0) {
    throw new Error('Winc sent a message without a valid Content-Length header.');
  }

  return length;
}

/**
 * Parses a JSON-RPC message body into an object.
 *
 * @param {string} body Decoded JSON message body.
 *
 * @returns {JsonObject} Parsed JSON-RPC message.
 *
 * @throws {Error} When the body is not a JSON object.
 */
function parseMessageBody(body: string): JsonObject {
  const message: unknown = JSON.parse(body);

  if (!isObject(message)) {
    throw new Error('Winc sent a JSON-RPC message that was not an object.');
  }

  return message;
}

/** Reads Content-Length framed JSON-RPC messages from an async byte stream. */
export class MessageReader {
  /** Async iterator over the message source. */
  private readonly input: AsyncIterator<Buffer | Uint8Array | string>;
  /** Bytes received but not yet consumed as a message. */
  private buffer = Buffer.alloc(0);

  /**
   * Creates a reader over an async stream.
   *
   * @param {AsyncIterable<Buffer | Uint8Array | string>} input Byte stream, defaulting to standard input.
   */
  constructor(input: AsyncIterable<Buffer | Uint8Array | string> = process.stdin) {
    this.input = input[Symbol.asyncIterator]();
  }

  /**
   * Reads the next JSON-RPC message.
   *
   * @returns {Promise<JsonObject | null>} The next message, or null when input ends cleanly.
   *
   * @throws {Error} When a frame is incomplete or malformed.
   */
  async read(): Promise<JsonObject | null> {
    while (true) {
      const frame = this.readFrame();

      if (frame !== null) {
        return frame;
      }

      const { value, done } = await this.input.next();

      if (done) {
        return this.finishOnEnd();
      }

      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      this.buffer = Buffer.concat([this.buffer, chunk]);
    }
  }

  /**
   * Consumes one complete frame already present in the buffer.
   *
   * @returns {JsonObject | null} Parsed message, or null when more bytes are needed.
   */
  private readFrame(): JsonObject | null {
    const separator = this.buffer.indexOf('\r\n\r\n');

    if (separator === -1) {
      return null;
    }

    const header = this.buffer.subarray(0, separator).toString('ascii');
    const length = readContentLength(header);
    const bodyStart = separator + 4;
    const frameEnd = bodyStart + length;

    if (this.buffer.length < frameEnd) {
      return null;
    }

    const body = this.buffer.subarray(bodyStart, frameEnd).toString('utf8');
    this.buffer = this.buffer.subarray(frameEnd);

    return parseMessageBody(body);
  }

  /**
   * Handles the end of the input stream.
   *
   * @returns {JsonObject | null} Null for a clean end, never a partial message.
   *
   * @throws {Error} When buffered bytes remain without a complete message.
   */
  private finishOnEnd(): JsonObject | null {
    if (this.buffer.length === 0) {
      return null;
    }

    throw new Error('Winc closed the connection in the middle of a message.');
  }
}

/**
 * Writes one Content-Length framed JSON-RPC message to standard output.
 *
 * @param {JsonObject} message Message to send.
 */
function writeToStdout(message: JsonObject): void {
  const body = Buffer.from(JSON.stringify(message), 'utf8');
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
}

/**
 * Reads the result field from a matching JSON-RPC response.
 *
 * @param {JsonObject} message Response message.
 * @param {string} method Method name used in error messages.
 *
 * @returns {unknown} Response result.
 *
 * @throws {Error} When the response contains an error or no result.
 */
function readResponseResult(message: JsonObject, method: string): unknown {
  if (isObject(message.error)) {
    const errorMessage = typeof message.error.message === 'string' ? message.error.message : `Winc rejected ${method}.`;
    throw new Error(errorMessage);
  }

  if (!('result' in message)) {
    throw new Error(`Winc returned an invalid response to ${method}.`);
  }

  return message.result;
}

/** Sends requests and notifications to Winc over JSON-RPC. */
export class WincClient implements RpcClient {
  /** Reader for messages arriving from Winc. */
  private readonly reader: MessageReader;
  /** Sink for outgoing messages. */
  private readonly writer: (message: JsonObject) => void;
  /** Messages received while waiting for a specific response. */
  private readonly queuedMessages: JsonObject[] = [];
  /** Identifier for the next outgoing request. */
  private nextRequestId = 1;

  /**
   * Creates a client over a message reader and writer.
   *
   * @param {MessageReader} reader Reader for incoming messages.
   * @param {(message: JsonObject) => void} writer Sink for outgoing messages.
   */
  constructor(reader: MessageReader = new MessageReader(), writer: (message: JsonObject) => void = writeToStdout) {
    this.reader = reader;
    this.writer = writer;
  }

  /**
   * Returns the next message sent by Winc.
   *
   * @returns {Promise<JsonObject | null>} The next message, or null when the connection closes.
   */
  async nextMessage(): Promise<JsonObject | null> {
    return this.queuedMessages.shift() ?? (await this.reader.read());
  }

  /**
   * Sends a request and waits for its matching response.
   *
   * @param {string} method JSON-RPC method name.
   * @param {JsonObject} params Request parameters.
   *
   * @returns {Promise<unknown>} The result field of the response.
   *
   * @throws {Error} When the connection closes or Winc returns an error response.
   */
  async request(method: string, params: JsonObject): Promise<unknown> {
    const id = this.nextRequestId;
    this.nextRequestId += 1;
    this.write({ jsonrpc: '2.0', id, method, params });

    return this.readResponse(id, method);
  }

  /**
   * Sends a JSON-RPC notification without waiting for a response.
   *
   * @param {string} method JSON-RPC method name.
   * @param {JsonObject} params Notification parameters.
   */
  notify(method: string, params: JsonObject): void {
    this.write({ jsonrpc: '2.0', method, params });
  }

  /**
   * Waits for the response to a request, queuing unrelated messages.
   *
   * @param {number} id Request identifier.
   * @param {string} method Method name used in error messages.
   *
   * @returns {Promise<unknown>} The result field of the matching response.
   *
   * @throws {Error} When the connection closes before the response arrives.
   */
  private async readResponse(id: number, method: string): Promise<unknown> {
    while (true) {
      const message = await this.reader.read();

      if (message === null) {
        throw new Error(`Winc closed the connection while handling ${method}.`);
      }

      if (message.id === id) {
        return readResponseResult(message, method);
      }

      this.queuedMessages.push(message);
    }
  }

  /**
   * Writes a message through the configured writer.
   *
   * @param {JsonObject} message Message to send.
   */
  private write(message: JsonObject): void {
    this.writer(message);
  }
}
