export const USERS_DIRECTORY = Symbol('USERS_DIRECTORY');

export interface UsersDirectory {
  findName(userId: number): Promise<string>;
  findEmail(userId: number): Promise<string>;
}
