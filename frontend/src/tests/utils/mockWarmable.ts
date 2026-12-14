/** A jest mock of a `warmable` service read (services/readCache): callable, with inert warm/peek/clear. */
export const mockWarmable = (): jest.Mock & { warm: jest.Mock; peek: jest.Mock; clear: jest.Mock } =>
  Object.assign(jest.fn(), { warm: jest.fn(), peek: jest.fn(), clear: jest.fn() });
