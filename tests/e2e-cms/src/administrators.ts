/** Two people who may do everything. The server of the tests creates them, with a password that opens nothing else. */
export const ADMINISTRATORS = ["Mara", "Jonas"] as const;
export type AdministratorName = (typeof ADMINISTRATORS)[number];

export const emailOf = (name: AdministratorName) => `${name.toLowerCase()}@knit-arcade.test`;
export const passwordOf = (name: AdministratorName) => `${name} knits in tests`;
