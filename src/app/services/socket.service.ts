import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

const baseUrl = environment.socketUrl;

@Injectable({
  providedIn: 'root'
})
export class SocketService {
  private socket: Socket;
  private usuarioIdActual: string | null = null; // 🌟 Guarda el UID para reconexiones automáticas

  constructor() {
    this.socket = io(baseUrl, {
      withCredentials: true,
      autoConnect: true
    });

    this.socket.on('connect', () => {
      console.log('⚡ [WEBSOCKET]: Conectado exitosamente al backend de presupuestos.');
      
      // Si ya teníamos un usuario logueado (ej. tras una reconexión), lo unimos de nuevo a su sala
      if (this.usuarioIdActual) {
        this.emitirEvento('unirse-sala-usuario', this.usuarioIdActual);
      }
    });

    this.socket.on('disconnect', () => {
      console.warn('❌ [WEBSOCKET]: Conexión perdida con el servidor Node.js.');
    });
  }

  /**
   * 👤 UNIRSE A SALA PRIVADA DEL USUARIO
   * Llamar desde el Dashboard/AppComponent o al hacer login/validarToken.
   */
  conectarSalaUsuario(usuarioId: string): void {
    if (!usuarioId) return;
    this.usuarioIdActual = usuarioId;
    if (this.socket.connected) {
      this.emitirEvento('unirse-sala-usuario', usuarioId);
    }
  }

  /**
   * 🚪 SALIR DE SALA (Al hacer Logout)
   */
  limpiarUsuario(): void {
    this.usuarioIdActual = null;
  }

  /**
   * 📡 ESCUCHAR EVENTOS EN TIEMPO REAL
   */
  escucharEvento(nombreEvento: string): Observable<any> {
    return new Observable((subscriber) => {
      this.socket.on(nombreEvento, (data) => {
        subscriber.next(data);
      });

      return () => {
        this.socket.off(nombreEvento);
      };
    });
  }

  /**
   * 📤 EMITIR EVENTOS HACIA EL BACKEND
   */
  emitirEvento(nombreEvento: string, payload?: any): void {
    this.socket.emit(nombreEvento, payload);
  }
}
