import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from './event-bus';

type Events = {
  Saludado: { readonly nombre: string };
  Despedido: { readonly nombre: string };
};

const makeBus = (correlationId: string | undefined = 'req-1') => {
  const logger = { error: vi.fn() };
  const bus = createEventBus<Events>({
    logger,
    correlationId: () => correlationId,
  });
  return { bus, logger };
};

describe('createEventBus (US-022, D8)', () => {
  it('entrega el payload a todos los suscriptores del evento, y solo a esos', async () => {
    const { bus } = makeBus();
    const primero = vi.fn().mockResolvedValue(undefined);
    const segundo = vi.fn().mockResolvedValue(undefined);
    const deOtroEvento = vi.fn().mockResolvedValue(undefined);
    bus.subscribe('Saludado', 'primero', primero);
    bus.subscribe('Saludado', 'segundo', segundo);
    bus.subscribe('Despedido', 'otro', deOtroEvento);

    await bus.publish('Saludado', { nombre: 'Rosa' });

    expect(primero).toHaveBeenCalledWith({ nombre: 'Rosa' });
    expect(segundo).toHaveBeenCalledWith({ nombre: 'Rosa' });
    expect(deOtroEvento).not.toHaveBeenCalled();
  });

  it('sin suscriptores no hace nada', async () => {
    const { bus, logger } = makeBus();

    await expect(
      bus.publish('Saludado', { nombre: 'Rosa' }),
    ).resolves.toBeUndefined();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('espera a que terminen los consumidores antes de resolver', async () => {
    const { bus } = makeBus();
    const orden: string[] = [];
    bus.subscribe('Saludado', 'lento', async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      orden.push('consumidor');
    });

    await bus.publish('Saludado', { nombre: 'Rosa' });
    orden.push('después de publish');

    expect(orden).toEqual(['consumidor', 'después de publish']);
  });

  it.each([
    [
      'rechaza su promesa',
      async () => {
        throw new Error('se cayó la base');
      },
    ],
    [
      'lanza antes de devolver una promesa',
      (() => {
        throw new Error('se cayó la base');
      }) as () => Promise<void>,
    ],
  ])(
    'un consumidor que %s no corta a los demás, publish no lanza y queda en el log',
    async (_caso, falla) => {
      const { bus, logger } = makeBus('req-42');
      const despues = vi.fn().mockResolvedValue(undefined);
      bus.subscribe('Saludado', 'auth.algo', falla);
      bus.subscribe('Saludado', 'organization.algo', despues);

      await expect(
        bus.publish('Saludado', { nombre: 'Rosa' }),
      ).resolves.toBeUndefined();

      expect(despues).toHaveBeenCalledOnce();
      expect(logger.error).toHaveBeenCalledOnce();
      expect(logger.error.mock.calls[0]?.[0]).toMatchObject({
        event: 'Saludado',
        handler: 'auth.algo',
        correlationId: 'req-42',
        err: expect.objectContaining({ message: 'se cayó la base' }),
      });
    },
  );

  it('el payload llega congelado: un consumidor no se lo cambia a otro', async () => {
    const { bus, logger } = makeBus();
    const vistos: string[] = [];
    bus.subscribe('Saludado', 'tramposo', async (payload) => {
      (payload as { nombre: string }).nombre = 'OTRO';
    });
    bus.subscribe('Saludado', 'honesto', async (payload) => {
      vistos.push(payload.nombre);
    });

    await bus.publish('Saludado', { nombre: 'Rosa' });

    expect(vistos).toEqual(['Rosa']);
    // En modo estricto, escribir en un objeto congelado lanza: queda en el log.
    expect(logger.error.mock.calls[0]?.[0]).toMatchObject({
      handler: 'tramposo',
    });
  });

  it('no cambia el objeto que recibió quien publica', async () => {
    const { bus } = makeBus();
    bus.subscribe('Saludado', 'nada', async () => {});
    const original = { nombre: 'Rosa' };

    await bus.publish('Saludado', original);

    expect(Object.isFrozen(original)).toBe(false);
  });
});
