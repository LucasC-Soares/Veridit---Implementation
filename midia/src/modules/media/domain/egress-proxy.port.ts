export const EGRESS_PROXY = Symbol('EGRESS_PROXY');

export interface EgressProxy {
  serverUrl(): Promise<string>;
}
