import { Profile } from "./profile";

export interface ConfigCorreo {
  activo: boolean;
  emailOperativo: string;
  appPassword?: string; // Solo se envía al guardar, el backend nunca la devuelve
  hostImap?: string;
  puertoImap?: number;
}

export class User {

  public profile?: Profile;

  constructor(
    public username: string,
    public email: string,
    public terminos: boolean,
    public password?: string,
    public google?: boolean,
    public role?: 'SUPERADMIN' | 'ADMIN' | 'PARTNER' | 'USER',
    public uid?: string,
    public configCorreo?: ConfigCorreo, // 👈 Nuevo campo multiusuario
    public createdAt?: Date,
    public updatedAt?: Date,
  ) {}

}

export class Role {
  id: number;
  name: string;
}
