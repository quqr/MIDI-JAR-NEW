export type DelegateHandler<TArgs = void> = (args: TArgs) => void;
export interface DelegateToken {
  readonly id: number;
  readonly handler: DelegateHandler<any>;
}
export class Delegate<TArgs = void> {
  protected handlers = new Map<number, DelegateHandler<TArgs>>();
  protected nextId = 0;
  get count(): number {
    return this.handlers.size;
  }
  get isEmpty(): boolean {
    return this.handlers.size === 0;
  }
  add(handler: DelegateHandler<TArgs>): DelegateToken {
    const id = this.nextId++;
    this.handlers.set(id, handler);
    return { id, handler };
  }
  remove(handlerOrToken: DelegateHandler<TArgs> | DelegateToken): void {
    if (typeof handlerOrToken === "function") {
      for (const [id, h] of this.handlers) {
        if (h === handlerOrToken) {
          this.handlers.delete(id);
          return; // 移除单个匹配项
        }
      }
    } else {
      this.handlers.delete(handlerOrToken.id);
    }
  }
  invoke(args: TArgs): void {
    this.handlers.forEach((handler) => {
      try {
        handler(args);
      } catch (err) {
        console.error("[Delegate] Handler execution error:", err);
      }
    });
  }
  clear(): void {
    this.handlers.clear();
  }
}
export class Action<T = void> extends Delegate<T> {
}
export class Func<TResult, TArgs = void> {
  private handler: ((args: TArgs) => TResult) | null = null;
  set(handler: (args: TArgs) => TResult): void {
    this.handler = handler;
  }
  remove(): void {
    this.handler = null;
  }
  invoke(args: TArgs): TResult | undefined {
    return this.handler?.(args);
  }
  get isEmpty(): boolean {
    return this.handler === null;
  }
}
class EventDispatcher<TArgs> extends Delegate<TArgs> {
  declare public invoke: (args: TArgs) => void;
}
export class Event<TArgs = void> {
  private readonly _dispatcher = new EventDispatcher<TArgs>();
  public internalInvoke(args: TArgs): void {
    this._dispatcher.invoke(args);
  }
  public add(handler: DelegateHandler<TArgs>): DelegateToken {
    return this._dispatcher.add(handler);
  }
  public remove(handlerOrToken: DelegateHandler<TArgs> | DelegateToken): void {
    this._dispatcher.remove(handlerOrToken);
  }
  public get subscribe() {
    return this.add.bind(this);
  }
  public get unsubscribe() {
    return this.remove.bind(this);
  }
}
export function weakClosure<TArgs>(
  handler: (this: any, args: TArgs) => void,
  context: any,
): DelegateHandler<TArgs> {
  if (typeof WeakRef !== "undefined") {
    const ref = new WeakRef(context);
    return (args) => {
      const ctx = ref.deref();
      if (ctx) handler.call(ctx, args);
      else console.warn("[WeakClosure] Context has been garbage collected.");
    };
  }
  return handler.bind(context);
}
export abstract class EventArgs {
  static readonly Empty: EventArgs = new (class extends EventArgs {})();
}
export class PropertyChangedEventArgs<T = any> extends EventArgs {
  constructor(
    public readonly propertyName: string,
    public readonly oldValue: T,
    public readonly newValue: T,
  ) {
    super();
  }
}
