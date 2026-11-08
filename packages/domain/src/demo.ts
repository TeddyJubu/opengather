// Local demo accounts, seeded by `pnpm demo:seed` and listed on the sign-in page in development mode only. They sign
// in like anyone else, with an emailed code that Mailpit catches. ponytail: "Host" stands in for an admin until
// operator accounts exist (policy.ts).
export const DEMO_ACCOUNTS = [
  { id: 'demo-host', role: 'Host', name: 'Demo Host', email: 'demo-host@cool-events.test' },
  { id: 'demo-member', role: 'Member', name: 'Demo Member', email: 'demo-member@cool-events.test' },
] as const;
