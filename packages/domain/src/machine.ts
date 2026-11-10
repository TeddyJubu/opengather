/**
 * The one place a lifecycle is declared. Commands ask a table whether a move is legal instead of re-deriving it from
 * status strings at each call site, and the same table is what a test or an agent reads to learn every legal move.
 *
 * Pure: no clock, no database, no framework. Declaring a machine never performs a write. The caller still owns the
 * transaction, the row lock and the lock order; the table only says which moves exist.
 */

/** A legal move: in `from`, the event `on` lands in `to`. A move whose target equals its source is an idempotent no-op. */
export type Move<S extends string, E extends string> = readonly [from: S, on: E, to: S];

export interface MachineSpec<S extends string, E extends string> {
  readonly id: string;
  /** Where the state is read from, so the map points at the column or fields rather than restating them. */
  readonly source: string;
  readonly initial: S;
  readonly states: readonly S[];
  readonly moves: readonly Move<S, E>[];
}

/** A derived phase: one value computed from several fields, with no persisted column of its own. */
export interface PhaseSpec<S extends string> {
  readonly id: string;
  readonly source: string;
  readonly initial: S;
  readonly states: readonly S[];
}

export interface MachineDescription {
  readonly id: string;
  readonly kind: 'lifecycle' | 'phase';
  readonly source: string;
  readonly initial: string;
  readonly states: readonly string[];
  readonly moves: readonly { readonly from: string; readonly on: string; readonly to: string }[];
}

export interface Machine<S extends string, E extends string> extends MachineSpec<S, E> {
  can(from: S, on: E): boolean;
  /** The state after a legal move, or null when the move is not legal. Null never means "unchanged". */
  next(from: S, on: E): S | null;
  /**
   * The states this move writes from: every source whose target differs. A guarded writer passes this straight to its
   * UPDATE, so the row can only move as the table says and the SQL guard cannot drift from the model. A self-move is a
   * no-op, so it is never handed to a writer: the caller returns success without touching the row.
   */
  writesFrom(on: E): readonly S[];
  describe(): MachineDescription;
}

export interface Phase<S extends string> extends PhaseSpec<S> {
  describe(): MachineDescription;
}

const key = (from: string, on: string) => `${from}\u0000${on}`;

/**
 * Builds a machine and checks the declaration itself: an unknown state or a duplicated move is a programming error and
 * throws at import, so a table can never silently disagree with itself.
 */
export function defineMachine<S extends string, E extends string>(spec: MachineSpec<S, E>): Machine<S, E> {
  const known = new Set<string>(spec.states);
  if (known.size !== spec.states.length) throw new Error(`${spec.id}: duplicate state`);
  if (!known.has(spec.initial)) throw new Error(`${spec.id}: initial state is not declared`);
  const table = new Map<string, S>();
  for (const [from, on, to] of spec.moves) {
    if (!known.has(from) || !known.has(to)) throw new Error(`${spec.id}: move ${from} -> ${to} names an undeclared state`);
    if (table.has(key(from, on))) throw new Error(`${spec.id}: duplicate move ${from} on ${on}`);
    table.set(key(from, on), to);
  }
  return {
    ...spec,
    can: (from, on) => table.has(key(from, on)),
    next: (from, on) => table.get(key(from, on)) ?? null,
    writesFrom: (on) => spec.moves.filter(([from, e, to]) => e === on && to !== from).map(([from]) => from),
    describe: () => ({
      id: spec.id,
      kind: 'lifecycle',
      source: spec.source,
      initial: spec.initial,
      states: [...spec.states],
      moves: spec.moves.map(([from, on, to]) => ({ from, on, to })),
    }),
  };
}

export function definePhase<S extends string>(spec: PhaseSpec<S>): Phase<S> {
  const known = new Set<string>(spec.states);
  if (known.size !== spec.states.length) throw new Error(`${spec.id}: duplicate state`);
  if (!known.has(spec.initial)) throw new Error(`${spec.id}: initial state is not declared`);
  return {
    ...spec,
    describe: () => ({
      id: spec.id,
      kind: 'phase',
      source: spec.source,
      initial: spec.initial,
      states: [...spec.states],
      moves: [],
    }),
  };
}

export type Described = { describe(): MachineDescription };

/** Every lifecycle and phase, as plain data: the answer to "what states can this be in, and what moves it". */
export function machineMap(machines: readonly Described[]): MachineDescription[] {
  return machines.map((m) => m.describe());
}
