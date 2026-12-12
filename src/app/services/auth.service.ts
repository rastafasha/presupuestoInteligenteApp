import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, catchError, map, Observable, of, tap } from 'rxjs';
import { RegisterForm } from '../auth/interfaces/register-form.interface';
import { environment } from 'src/environments/environment';
import { ConfigCorreo, User } from '../models/user';
import { SocketService } from './socket.service';

const baseUrl = environment.apiUrl;

@Injectable({
  providedIn: 'root',
})
export class AuthService {

  public usuario: User | null = null;
  public estaAutenticado = false;
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  public auth2: any;

  constructor(
    private router: Router,
    public http: HttpClient,
    private socketService: SocketService // 👈 Inyectamos SocketService
  ) {
    this.getLocalStorage();
  }

  get token(): string {
    return localStorage.getItem('token') || '';
  }

  get role(): 'SUPERADMIN' | 'ADMIN' | 'USER' | 'PARTNER' {
    return this.usuario.role;
  }

  get uid(): string {
    return this.usuario?.uid || '';
  }

  get headers() {
    return {
      headers: {
        'x-token': this.token
      }
    }
  }

  guardarLocalStorage(token: string, userData: any) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    this.getLocalStorage();
  }

  getLocalStorage(): User | null {
    const authStr = localStorage.getItem('estaAutenticado');
    this.estaAutenticado = authStr === 'true';

    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');

    if (token && userStr) {
      try {
        const userData = JSON.parse(userStr);
        this.usuario = new User(
          userData.username || '',
          userData.email || '',
          userData.terminos || false,
          undefined,
          userData.google || false,
          userData.role,
          userData.uid,
          userData.configCorreo, // 🌟 Hidratamos la configuración de correo
          userData.createdAt ? new Date(userData.createdAt) : undefined,
          userData.updatedAt ? new Date(userData.updatedAt) : undefined
        );
        this.currentUserSubject.next(this.usuario);

        // 🌟 Conectamos automáticamente a la sala privada de Socket.io
        if (this.usuario.uid) {
          this.socketService.conectarSalaUsuario(this.usuario.uid);
        }
      } catch (e) {
        console.error('Error parsing user from localStorage:', e);
        this.usuario = null;
        this.currentUserSubject.next(null);
      }
    } else {
      this.usuario = null;
      this.currentUserSubject.next(null);
    }

    return this.usuario;
  }

  getEstaAutenticado(): boolean {
    return this.estaAutenticado;
  }

  login(formData: any) {
    return this.http.post(`${baseUrl}/auth/login`, formData)
      .pipe(
        tap((resp: any) => {
          localStorage.setItem('estaAutenticado', 'true');
          this.guardarLocalStorage(resp.token, resp.user);
        })
      )
  }

  logout() {
    this.socketService.limpiarUsuario(); // 🌟 Limpiamos la sala privada
    this.currentUserSubject.next(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('estaAutenticado');
    localStorage.removeItem('cart');
    this.usuario = null;
    this.estaAutenticado = false;
    this.refresh();
    this.router.navigateByUrl('./login');
  }

  refresh(): void {
    window.location.reload();
    this.router.navigateByUrl('/home');
  }

crearUsuario(formData: RegisterForm){
    return this.http.post(`${baseUrl}/usuarios/crear`, formData)
    .pipe(
      tap((resp: any) => {
        this.guardarLocalStorage(resp.token, resp.user);
      })
    )
  }

  

  closeMenu() {
    var menuLateral = document.getElementsByClassName("sidebar");
    for (var i = 0; i < menuLateral.length; i++) {
      menuLateral[i].classList.remove("active");
    }
  }

  getLocalDarkMode() {
    if (localStorage.getItem('darkmode')) {
      var element = document.body;
      element.classList.add("darkmode");
    }
  }

  validarToken(): Observable<boolean> {
    return this.http.get(`${baseUrl}/auth/renew`, {
      headers: {
        'x-token': this.token
      }
    }).pipe(
      map((resp: any) => {
        const { username, email, google, role, uid, configCorreo } = resp.usuario;

        this.usuario = new User(username, email, !!google, undefined, !!google, role, uid, configCorreo);
        this.guardarLocalStorage(resp.token, resp.usuario);
        return true;
      }),
      catchError(error => of(false))
    );
  }
  actualizarConfigCorreo(data: ConfigCorreo): Observable<any> {
    return this.http.put(`${baseUrl}/usuarios/config-correo`, data, this.headers)
      .pipe(
        tap((resp: any) => {
          if (resp.ok && resp.usuario) {
            // Actualizamos el usuario en localStorage conservando el token actual
            this.guardarLocalStorage(this.token, resp.usuario);
          }
        })
      );
  }

  set_recovery_token(email): Observable<any> {

    const url = `${baseUrl}/auth/user_token/set/${email}`;
    return this.http.get<any>(url, this.headers)
  }


  verify_token(email, codigo): Observable<any> {
    const url = `${baseUrl}/auth/user_verify/token/${email}/${codigo}`;
    return this.http.get<any>(url, this.headers)
  }

  change_password(email, data): Observable<any> {
    debugger
    const url = `${baseUrl}/auth/user_password/change/${email}/${data}`;
    return this.http.put<any>(url, this.headers)
  }
  forgotPassword(data): Observable<any> {
    debugger
    const url = `${baseUrl}/auth/user_password/change/${data}`;
    return this.http.put<any>(url, this.headers)
  }




}
