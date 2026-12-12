import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Cotizacion } from '../models/cotizacion';

const baseUrl = environment.apiUrl;

// 🌟 1. Definimos una interfaz limpia para la nueva estructura de ofertas elegidas
export interface OfertaElegida {
  articulo: string;
  proveedor: string;
  costo: number;
  gananciaAplicada: number;
  precioVenta: number;
}

// 🌟 2. Definimos los dos tipos de Payload posibles
export interface PayloadIndividual {
  cotizacionId: string;
  porcentajeGanancia: number;
  precioCostoSeleccionado: number;
  nombreProveedorSeleccionado: string;
  canalEnvio: 'whatsapp' | 'correo';
}

export interface PayloadConsolidado {
  cotizacionId: string;
  canalEnvio: 'whatsapp' | 'correo';
  ofertasElegidas: OfertaElegida[];
}

@Injectable({
  providedIn: 'root'
})
export class CotizacionService {

  private baseUrlapi = baseUrl+'/cotizaciones';

  constructor(private http: HttpClient) { }

  get token(): string {
    return localStorage.getItem('token') || '';
  }

  get headers() {
    return {
      headers: {
        'x-token': this.token
      }
    }
  }


  /**
   * 🔵 OBTENER HISTORIAL DE COTIZACIONES
   * GET: /api/cotizaciones/historial
   */
  obtenerHistorialCotizaciones(): Observable<Cotizacion[]> {
    return this.http.get<{ ok: boolean; cotizaciones: Cotizacion[] }>(
      `${this.baseUrlapi}/historial`,
      this.headers
    ).pipe(
      map(response => response.cotizaciones)
    );
  }

  /**
   * 🔍 OBTENER COTIZACIONES POR CLIENTE
   * GET: /api/cotizaciones/cliente/:clienteId
   */
  obtenerCotizacionesPorCliente(clienteId: string): Observable<Cotizacion[]> {
    return this.http.get<{ ok: boolean; cotizaciones: Cotizacion[] }>(
      `${this.baseUrlapi}/cliente/${clienteId}`,
      this.headers
    ).pipe(
      map(response => response.cotizaciones)
    );
  }

  /**
   * 🔎 BUSCAR CLIENTE POR COTIZACIÓN
   * GET: /api/cotizaciones/buscar-por-cotizacion/:cotId
   */
  buscarClientePorCotizacion(cotId: string): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrlapi}/buscar-por-cotizacion/${cotId}`,
      this.headers
    );
  }

  /**
   * 🚀 DISPARAR PROPUESTA COMERCIAL MANUAL
   * POST: /api/cotizaciones/enviar-propuesta
   */
  enviarPropuestaComercial(
    payload: PayloadIndividual | PayloadConsolidado
  ): Observable<{ ok: boolean; msg: string; precioFinalVenta: number }> {
    return this.http.post<{ ok: boolean; msg: string; precioFinalVenta: number }>(
      `${this.baseUrlapi}/enviar-propuesta`,
      payload,
      this.headers
    );
  }

  /**
   * 🔍 AUXILIAR DE NEGOCIO: Operación matemática para calcular el precio final de venta.
   */
  calcularPrecioVenta(precioCosto: number, porcentajeGanancia: number): number {
    const costo = parseFloat(precioCosto.toString()) || 0;
    const margen = parseFloat(porcentajeGanancia.toString()) || 0;

    if (margen <= 0) return costo;

    return costo * (1 + (margen / 100));
  }
}
