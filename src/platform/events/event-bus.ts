/**
 * Bus de eventos en proceso (US-022, D8). Es genérico: no sabe de
 * colaboradores ni de cuentas, solo de un mapa nombre → payload que le da
 * quien lo crea (src/shared/events/integration-events.ts).
 *
 * Hay uno por cada buildApp, no un singleton del módulo: los e2e llaman a
 * buildApp() muchas veces y con un singleton cada llamada sumaría otra
 * suscripción, y los efectos se repetirían.
 */

/** Un consumidor. Si falla, el bus lo registra y sigue con los demás. */
export type EventHandler<P> = (payload: P) => Promise<void>;

/** Lo que necesita quien publica: el caso de uso no ve `subscribe`. */
export interface EventPublisher<M> {
  publish<K extends keyof M & string>(name: K, payload: M[K]): Promise<void>;
}

export interface EventBus<M> extends EventPublisher<M> {
  /** `handlerName` sale en el log si el consumidor falla. */
  subscribe<K extends keyof M & string>(
    name: K,
    handlerName: string,
    handler: EventHandler<M[K]>,
  ): void;
}

export interface EventBusDeps {
  logger: { error(details: object, message: string): void };
  /** El requestId de la petición en curso, para unir el fallo con su petición. */
  correlationId: () => string | undefined;
}

interface Subscription {
  readonly handlerName: string;
  readonly handler: EventHandler<never>;
}

export const createEventBus = <M extends object>({
  logger,
  correlationId,
}: EventBusDeps): EventBus<M> => {
  const subscriptions = new Map<string, Subscription[]>();

  return {
    subscribe(name, handlerName, handler) {
      const list = subscriptions.get(name) ?? [];
      list.push({ handlerName, handler: handler as EventHandler<never> });
      subscriptions.set(name, list);
    },

    /**
     * Espera a todos los consumidores y nunca lanza (D10): quien publica ya
     * hizo su commit, y un consumidor que falla no puede deshacerlo.
     */
    async publish(name, payload) {
      const list = subscriptions.get(name) ?? [];
      // Congelado: un consumidor no le cambia el payload a los demás (D8).
      const frozen = Object.freeze({ ...payload }) as never;
      const results = await Promise.allSettled(
        // El async convierte también un throw síncrono en una promesa
        // rechazada: así allSettled lo atrapa y no corta a los demás.
        list.map(async ({ handler }) => handler(frozen)),
      );
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          logger.error(
            {
              event: name,
              handler: list[index]?.handlerName,
              correlationId: correlationId(),
              err: result.reason,
            },
            'Falló un consumidor de evento; el cambio que lo publicó se mantiene',
          );
        }
      });
    },
  };
};
