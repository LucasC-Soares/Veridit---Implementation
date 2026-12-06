export const USERS_DIRECTORY = Symbol('USERS_DIRECTORY');

export interface RecordHolder {
  name: string;
  cpf: string;
}

export interface UsersDirectory {
  findHolder(userId: number): Promise<RecordHolder>;
}
