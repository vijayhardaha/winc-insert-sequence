/**
 * A JSON object with unknown property values.
 *
 * @property {unknown} [key] - Any property received from or sent to Winc.
 */
export interface JsonObject {
  [key: string]: unknown;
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

/** Reads Content-Length framed JSON-RPC messages from standard input. */
export class MessageReader {
  /** Async iterator over the standard input stream. */
  private readonly input = process.stdin[Symbol.asyncIterator]();
  /** Bytes received but not yet consumed as a message. */
  private buffer = Buffer.alloc(0);

  /**
   * Reads the next JSON-RPC message.
   *
   * @returns {Promise<JsonObject | null>} The next message, or null when input ends cleanly.
   *
   * @throws {Error} When a frame is incomplete or malformed.
   */
  async read(): Promise<JsonObject | null> {
    while (true) {
      const separator = this.buffer.indexOf('\r\n\r\n');

      if (separator !== -1) {
        const header = this.buffer.subarray(0, separator).toString('ascii');
        const lengthHeader = header
          .split(/\r?\n/)
          .find((line) => line.slice(0, line.indexOf(':')).toLowerCase() === 'content-length');
        const length =
          lengthHeader === undefined ? Number.NaN : Number(lengthHeader.slice(lengthHeader.indexOf(':') + 1).trim());

        if (!Number.isSafeInteger(length) || length < 0) {
          throw new Error('Winc sent a message without a valid Content-Length header.');
        }

        const bodyStart = separator + 4;
        const frameEnd = bodyStart + length;

        if (this.buffer.length >= frameEnd) {
          const body = this.buffer.subarray(bodyStart, frameEnd).toString('utf8');
          this.buffer = this.buffer.subarray(frameEnd);
          const message: unknown = JSON.parse(body);

          if (!isObject(message)) {
            throw new Error('Winc sent a JSON-RPC message that was not an object.');
          }

          return message;
        }
      }

      const { value, done } = await this.input.next();

      if (done) {
        if (this.buffer.length === 0) {
          return null;
        }

        throw new Error('Winc closed the connection in the middle of a message.');
      }

      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      this.buffer = Buffer.concat([this.buffer, chunk]);
    }
  }
}

/** Sends requests and notifications to Winc over JSON-RPC. */
export class WincClient {
  /** Reader for messages arriving on standard input. */
  private readonly reader = new MessageReader();
  /** Messages received while waiting for a specific response. */
  private readonly queuedMessages: JsonObject[] = [];
  /** Identifier for the next outgoing request. */
  private nextRequestId = 1;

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

    while (true) {
      const message = await this.reader.read();

      if (message === null) {
        throw new Error(`Winc closed the connection while handling ${method}.`);
      }

      if (message.id === id) {
        if (isObject(message.error)) {
          const errorMessage =
            typeof message.error.message === 'string' ? message.error.message : `Winc rejected ${method}.`;
          throw new Error(errorMessage);
        }

        if (!('result' in message)) {
          throw new Error(`Winc returned an invalid response to ${method}.`);
        }

        return message.result;
      }

      this.queuedMessages.push(message);
    }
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
   * Writes a Content-Length framed JSON-RPC message to standard output.
   *
   * @param {JsonObject} message Message to send.
   */
  private write(message: JsonObject): void {
    const body = Buffer.from(JSON.stringify(message), 'utf8');
    process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
    process.stdout.write(body);
  }
}
