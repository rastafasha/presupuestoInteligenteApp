import {
  Component, Input,
  OnInit, SimpleChanges,
  OnChanges, Output,
  EventEmitter, OnDestroy,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthService } from 'src/app/services/auth.service';
import { SocketService } from 'src/app/services/socket.service';
import Swal from 'sweetalert2';
import { CotizacionService, PayloadConsolidado } from 'src/app/services/cotizacion.service';

declare var bootstrap: any;

@Component({
  selector: 'app-project-edit',
  templateUrl: './project-edit.component.html',
  styleUrls: ['./project-edit.component.css'],
  standalone: false
})
export class ProjectEditComponent implements OnInit, OnChanges, OnDestroy {
  @Input() projectSeleccionado: any;
  @Output() refreshProjectList: EventEmitter<void> = new EventEmitter<void>();
  @Output() closeModal: EventEmitter<void> = new EventEmitter<void>();

  title: string = 'Ficha del Cliente';
  usuario: any;
  isLoading: boolean = false;
  stepActual: number = 1;

  cotizacionSeleccionada: any = null;
  cotizaciones: any[] = [];
  private socketSub!: Subscription;

  filtroArticuloSeleccionado: string | null = null;

  constructor(
    private authService: AuthService,
    private cotizacionService: CotizacionService,
    private socketService: SocketService
  ) { }

  ngOnInit(): void {
    this.usuario = this.authService.getLocalStorage();

    // 🌟 LA CLAVE DE CARGA INICIAL: Apenas se inicializa el modal, disparamos la descarga
    // Esto asegura que el contador pase de 0 a 1 inmediatamente al abrir la ficha
    if (this.projectSeleccionado?._id) {
      console.log('🔌 [INIT]: Cargando historial para el cliente:', this.projectSeleccionado.nombre);
      this.getCotizaciones(false);
    }

    // 🔌 ENGRANAJE EN VIVO: Escuchamos el WebSocket para inyectar cotizaciones en tiempo real
    this.socketSub = this.socketService.escucharEvento('nueva-solicitud-entrante')
      .subscribe((nuevaCot: any) => {
        const clienteIdActual = this.projectSeleccionado?._id;
        nuevaCot._id = nuevaCot._id || nuevaCot.cotizacionId;

        if (clienteIdActual && nuevaCot.cliente?.id === clienteIdActual) {
          console.log('🚀 [SOCKET]: Nueva cotización en vivo:', nuevaCot);

          if (nuevaCot.proveedoresEncontrados && nuevaCot.proveedoresEncontrados.length > 0) {
            nuevaCot.proveedoresEncontrados.forEach((prov: any) => {
              prov.seleccionado = false;
              prov.porcentajeGanancia = prov.porcentajeGanancia || 0;
              prov.precioVentaFinal = prov.precioCosto;
            });
          }

          this.cotizaciones.unshift(nuevaCot);
          this.cotizacionSeleccionada = nuevaCot;
        }
      });
  }
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['projectSeleccionado'] && changes['projectSeleccionado'].currentValue) {
      const project = changes['projectSeleccionado'].currentValue;
      this.projectSeleccionado = project;

      console.log('👤 Cliente seleccionado cargado en el modal:', this.projectSeleccionado);

      // 🌟 RE-DISPARAMOS AQUÍ POR SI CAMBIAS DE CLIENTE EN LA LISTA PRINCIPAL
      this.getCotizaciones(false);

      if (project.abrirEnPasoDos) {
        this.stepActual = 2;
        delete project.abrirEnPasoDos;
      } else {
        this.stepActual = 1;
      }
    }
  }

  irAlPasoDos(): void {
    console.log('⚡ [NAVEGACIÓN]: Solicitando avance al Paso 2. Descargando datos...');
    this.getCotizaciones(true); // 🚀 Pasamos 'true' para indicar que queremos conmutar la pantalla al finalizar la descarga
  }

  /**
 * Carga las cotizaciones del cliente y repara la estructura del seeder al vuelo
 */
  getCotizaciones(cambiarDePaso: boolean = false): void {
    const clienteId = this.projectSeleccionado?._id;
    if (!clienteId) return;

    this.isLoading = true;
    this.cotizacionService.obtenerCotizacionesPorCliente(clienteId).subscribe({
      next: (resp: any) => {
        const listadoCrudo = resp.cotizaciones || resp || [];

        this.cotizaciones = listadoCrudo.map((cot: any) => {
          if (cot.proveedoresEncontrados && cot.proveedoresEncontrados.length > 0) {
            cot.proveedoresEncontrados.forEach((prov: any, index: number) => {
              prov.seleccionado = false;
              prov.porcentajeGanancia = prov.porcentajeGanancia || 0;
              prov.precioVentaFinal = prov.precioVentaFinal || prov.precioCosto;

              // Si el registro del seeder viene vacío o dice 'General', le inyectamos su artículo correspondiente
              const stringProductoAsociado = (prov.productoAsociado || '').toLowerCase().trim();
              if (!prov.productoAsociado || stringProductoAsociado === 'general' || stringProductoAsociado === '') {
                if (cot.articulosDetallados && cot.articulosDetallados.length > 0) {
                  // Mapeo circular: vincula por índice de fila. Si hay desfase, toma el primero.
                  const articuloReal = cot.articulosDetallados[index] || cot.articulosDetallados[0];
                  prov.productoAsociado = articuloReal.productoDetalle;
                }
              }
            });
          }
          return cot;
        });

        // 🌟 LA REPARACIÓN ASÍNCRONA MAESTRA:
        if (this.cotizaciones.length > 0) {
          // Asignamos el primer objeto individual (el más reciente) para poblar las subtablas
          this.cotizacionSeleccionada = this.cotizaciones[0];

          // 🔥 CONTROL DE FLUJO SEGURO: Conmutamos al Paso 2 únicamente si los datos ya están en memoria
          if (cambiarDePaso) {
            this.stepActual = 2;
          }
        } else {
          this.cotizacionSeleccionada = null;
        }

        this.isLoading = false;
        console.log('📊 [CRM]: Datos cargados y validados. Paso actual:', this.stepActual);
      },
      error: (err) => {
        this.isLoading = false;
        console.error('❌ Error recuperando requerimientos:', err);
      }
    });
  }
  /**
 * Permite cambiar la cotización activa en foco al hacer clic en el historial
 */
  seleccionarCotizacionDelHistorial(cotizacion: any): void {
    this.cotizacionSeleccionada = cotizacion;
    this.filtroArticuloSeleccionado = null; // Limpiamos filtros previos

    // Opcional: Si quieres que al hacer clic salte directo a ver sus precios, descomenta la línea de abajo
    // this.stepActual = 2;

    console.log('🔄 Cambiado el foco del modal a la cotización anterior:', this.cotizacionSeleccionada);
  }


  filtrarProveedoresPorArticulo(detalleProducto: string): void {
    if (this.filtroArticuloSeleccionado === detalleProducto) {
      this.filtroArticuloSeleccionado = null;
    } else {
      this.filtroArticuloSeleccionado = detalleProducto;
    }
  }

  get proveedoresFiltrados(): any[] {
    const listaCompleta = this.cotizacionSeleccionada?.proveedoresEncontrados || [];

    if (!this.filtroArticuloSeleccionado) {
      return listaCompleta;
    }

    const filtroLimpio = this.filtroArticuloSeleccionado.toLowerCase().trim();

    return listaCompleta.filter((prov: any) => {
      if (!prov.productoAsociado) return false;

      const productoProv = prov.productoAsociado.toLowerCase().trim();

      // 🌟 INTELIGENCIA DE FALLBACK PARA EL ERROR 429:
      // Si la data del scraper es la de contingencia ("General"), no bloqueamos la UI y mostramos las opciones siempre
      if (productoProv === 'general') return true;

      const palabrasFiltro = filtroLimpio.split(' ').filter(p => p.length > 2);
      const coincideTexto = productoProv.includes(filtroLimpio) || filtroLimpio.includes(productoProv);
      const coincidePalabraClave = palabrasFiltro.some(palabra => productoProv.includes(palabra));

      return coincideTexto || coincidePalabraClave;
    });
  }

  obtenerImagenProducto(nombreProducto: string, imagenDirecta?: string): string | null {
    if (imagenDirecta && imagenDirecta.startsWith('http')) return imagenDirecta;

    const nombreLimpio = (nombreProducto || '').toLowerCase().trim();

    // 1. Buscar en las ofertas del scraper asociadas a este artículo
    const provMatch = this.cotizacionSeleccionada?.proveedoresEncontrados?.find((p: any) => {
      const prodProv = (p.productoAsociado || '').toLowerCase().trim();
      return p.imagenUrl && (prodProv === nombreLimpio || prodProv.includes(nombreLimpio) || nombreLimpio.includes(prodProv));
    });
    if (provMatch?.imagenUrl) return provMatch.imagenUrl;

    // 2. Fallback a la imagen principal de la cotización
    return this.cotizacionSeleccionada?.imagenAdjuntaUrl || null;
  }

  /**
 * Duplica una oferta existente para cotizar otro proveedor o variante del mismo artículo
 */
  duplicarOferta(proveedor: any): void {
    if (!this.cotizacionSeleccionada) return;
    if (!this.cotizacionSeleccionada.proveedoresEncontrados) {
      this.cotizacionSeleccionada.proveedoresEncontrados = [];
    }

    const nuevaOferta = {
      nombreProveedor: `${proveedor.nombreProveedor} (Alt.)`,
      precioCosto: 0,
      porcentajeGanancia: proveedor.porcentajeGanancia || 0,
      precioVentaFinal: 0,
      urlOrigen: proveedor.urlOrigen || '',
      contactoProveedor: 'Manual',
      productoAsociado: proveedor.productoAsociado || this.filtroArticuloSeleccionado || 'Artículo Solicitado',
      seleccionado: true,
      esManual: true // Permite editar el nombre del proveedor directamente en la fila
    };

    const index = this.cotizacionSeleccionada.proveedoresEncontrados.indexOf(proveedor);
    if (index > -1) {
      this.cotizacionSeleccionada.proveedoresEncontrados.splice(index + 1, 0, nuevaOferta);
    } else {
      this.cotizacionSeleccionada.proveedoresEncontrados.push(nuevaOferta);
    }
  }

  /**
   * Agrega una fila en blanco vinculada al artículo filtrado (o al primero de la solicitud)
   */
  agregarOfertaManual(): void {
    if (!this.cotizacionSeleccionada) return;
    if (!this.cotizacionSeleccionada.proveedoresEncontrados) {
      this.cotizacionSeleccionada.proveedoresEncontrados = [];
    }

    const articuloPorDefecto =
      this.filtroArticuloSeleccionado ||
      this.cotizacionSeleccionada.articulosDetallados?.[0]?.productoDetalle ||
      this.cotizacionSeleccionada.productoSolicitado ||
      'Artículo Solicitado';

    this.cotizacionSeleccionada.proveedoresEncontrados.push({
      nombreProveedor: '',
      precioCosto: 0,
      porcentajeGanancia: 0,
      precioVentaFinal: 0,
      urlOrigen: '',
      contactoProveedor: 'Manual',
      productoAsociado: articuloPorDefecto,
      seleccionado: true,
      esManual: true
    });
  }

  /**
   * Elimina una fila de oferta (manual o duplicada) de la tabla actual
   */
  eliminarOferta(proveedor: any): void {
    if (!this.cotizacionSeleccionada?.proveedoresEncontrados) return;

    const index = this.cotizacionSeleccionada.proveedoresEncontrados.indexOf(proveedor);
    if (index > -1) {
      this.cotizacionSeleccionada.proveedoresEncontrados.splice(index, 1);
    }
  }


  calcularPrecioVenta(proveedor: any): void {
    if (!proveedor) return;
    const costoBase = parseFloat(proveedor.precioCosto) || 0;
    const margen = parseFloat(proveedor.porcentajeGanancia) || 0;
    proveedor.precioVentaFinal = Number((costoBase * (1 + (margen / 100))).toFixed(2));
  }

  /**
 * Cambia el estado de selección de la oferta y recalcula de inmediato para habilitar los campos
 */
  alternarSeleccion(proveedor: any): void {
    proveedor.seleccionado = !proveedor.seleccionado;

    // Si el usuario desmarca la opción, reseteamos su ganancia y precio para mantener limpia la UI
    if (!proveedor.seleccionado) {
      proveedor.porcentajeGanancia = 0;
      proveedor.precioVentaFinal = proveedor.precioCosto;
    }
  }

  hayProveedoresSeleccionados(): boolean {
    return this.cotizacionSeleccionada?.proveedoresEncontrados?.some((p: any) => p.seleccionado) || false;
  }

  obtenerCantidadSeleccionados(): number {
    return this.cotizacionSeleccionada?.proveedoresEncontrados?.filter((p: any) => p.seleccionado).length || 0;
  }

  /**
   * Busca la cantidad solicitada en articulosDetallados para un productoAsociado
   */
  obtenerCantidadArticulo(productoAsociado: string): number {
    if (!this.cotizacionSeleccionada?.articulosDetallados?.length || !productoAsociado) {
      return 1;
    }
    const nombreBuscado = productoAsociado.toLowerCase().trim();
    const match = this.cotizacionSeleccionada.articulosDetallados.find((art: any) => {
      const detalle = (art.productoDetalle || '').toLowerCase().trim();
      return detalle.includes(nombreBuscado) || nombreBuscado.includes(detalle);
    });
    return match?.cantidad ? Number(match.cantidad) : 1;
  }

  /**
   * Calcula el subtotal acumulado de todas las ofertas marcadas con checkbox
   */
  obtenerTotalConsolidado(): number {
    const seleccionados = this.cotizacionSeleccionada?.proveedoresEncontrados?.filter((p: any) => p.seleccionado) || [];
    return seleccionados.reduce((acc: number, p: any) => {
      const cantidad = this.obtenerCantidadArticulo(p.productoAsociado);
      const precioUnitario = parseFloat(p.precioVentaFinal ?? p.precioCosto) || 0;
      return acc + (precioUnitario * cantidad);
    }, 0);
  }

  /**
   * 🚀 DESPACHO CONSOLIDADO CON RESUMEN DETALLADO DE VERIFICACIÓN
   */
  despacharPresupuestoConsolidado(): void {
    if (!this.cotizacionSeleccionada) return;

    const cotizacionIdReal = this.cotizacionSeleccionada._id || this.cotizacionSeleccionada.cotizacionId;
    if (!cotizacionIdReal) {
      Swal.fire('Error', 'No se encontró el ID de la cotización. Recarga la ficha e intenta de nuevo.', 'error');
      return;
    }

    const seleccionados = (this.cotizacionSeleccionada.proveedoresEncontrados || []).filter((p: any) => p.seleccionado);

    if (seleccionados.length === 0) {
      Swal.fire('Selección vacía', 'Marca al menos una oferta con el checkbox antes de enviar.', 'warning');
      return;
    }

    // Validar que no haya precios en $0 (por ejemplo, enlaces de fallback sin precio)
    const tienePrecioCero = seleccionados.some((p: any) => (parseFloat(p.precioVentaFinal ?? p.precioCosto) || 0) <= 0);
    if (tienePrecioCero) {
      Swal.fire(
        'Precio en $0.00 detectado',
        'Una de las opciones seleccionadas tiene costo $0.00. Ingresa un costo válido o desmárcala antes de enviar.',
        'warning'
      );
      return;
    }

    const faltaNombreProveedor = seleccionados.some((p: any) => !p.nombreProveedor || p.nombreProveedor.trim() === '');
    if (faltaNombreProveedor) {
      Swal.fire(
        'Falta nombre de proveedor',
        'Escribe el nombre del proveedor en todas las opciones manuales marcadas antes de enviar.',
        'warning'
      );
      return;
    }

    // Construimos las ofertas aplicando cantidad y redondeo limpio a 2 decimales
    const ofertasElegidas = seleccionados.map((p: any) => {
      const cantidad = this.obtenerCantidadArticulo(p.productoAsociado);
      const precioUnitario = parseFloat(p.precioVentaFinal ?? p.precioCosto) || 0;
      const subtotalVenta = Number((precioUnitario * cantidad).toFixed(2));

      return {
        articulo: cantidad > 1 ? `${cantidad}x ${p.productoAsociado}` : (p.productoAsociado || 'Artículo Solicitado'),
        proveedor: p.nombreProveedor,
        costo: Number(p.precioCosto) || 0,
        gananciaAplicada: Number(p.porcentajeGanancia) || 0,
        precioVenta: subtotalVenta
      };
    });

    const totalGeneral = ofertasElegidas.reduce((sum: number, item: any) => sum + item.precioVenta, 0);
    const correoExistente = (this.projectSeleccionado?.correo || '').trim();
    const canalEnvio: 'whatsapp' | 'correo' = 'correo'; // Siempre priorizamos envío formal por correo

    // Construimos la tabla HTML del resumen para auditar antes del envío
    const filasResumenHtml = ofertasElegidas.map((item: any) => `
      <tr>
        <td style="text-align:left; padding:6px; border-bottom:1px solid #eee;">
          <strong>${item.articulo}</strong><br>
          <small style="color:#666;">Prov: ${item.proveedor} (+${item.gananciaAplicada}%)</small>
        </td>
        <td style="text-align:right; padding:6px; border-bottom:1px solid #eee; font-weight:600;">
          $${item.precioVenta.toFixed(2)}
        </td>
      </tr>
    `).join('');

    // Si no tiene correo en la ficha, incluimos un input dentro del resumen
    const bloqueCorreoHtml = correoExistente
      ? `<p style="margin-bottom:8px;">
           <strong>Cliente:</strong> ${this.projectSeleccionado?.nombre || 'Cliente'}<br>
           <strong>Enviar presupuesto a:</strong> <span style="color:#0d6efd;">${correoExistente}</span>
         </p>`
      : `<div style="margin-bottom:10px; text-align:left;">
           <p style="margin-bottom:4px;"><strong>Cliente:</strong> ${this.projectSeleccionado?.nombre || 'Cliente'} (Entró por WhatsApp)</p>
           <label for="swal-input-correo" style="font-size:13px; font-weight:600; color:#d97706;">
             ⚠️ Este cliente no tiene correo registrado. Ingrésalo para enviarle la cotización:
           </label>
           <input id="swal-input-correo" type="email" class="swal2-input" style="width:100%; margin:6px 0 0 0; font-size:14px;" placeholder="cliente@empresa.com">
         </div>`;

    const htmlResumen = `
      <div style="text-align:left; font-size:14px;">
        ${bloqueCorreoHtml}
        <table style="width:100%; border-collapse:collapse; margin:10px 0;">
          <thead>
            <tr style="background:#f8f9fa;">
              <th style="text-align:left; padding:6px;">Artículo / Proveedor</th>
              <th style="text-align:right; padding:6px;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${filasResumenHtml}
          </tbody>
          <tfoot>
            <tr>
              <td style="text-align:left; padding:8px 6px; font-weight:bold;">TOTAL A ENVIAR:</td>
              <td style="text-align:right; padding:8px 6px; font-weight:bold; color:#28a745; font-size:16px;">
                $${totalGeneral.toFixed(2)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;

    Swal.fire({
      title: 'Resumen de Propuesta Comercial',
      html: htmlResumen,
      icon: 'info',
      target: document.getElementById('editProject') || document.body, // <-- EVITA EL BLOQUEO DE FOCO DE BOOTSTRAP
      showCancelButton: true,
      confirmButtonColor: '#28a745',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Confirmar y Enviar por Correo',
      cancelButtonText: 'Revisar',
      didOpen: () => {
        const inputEl = document.getElementById('swal-input-correo') as HTMLInputElement;
        if (inputEl) {
          inputEl.focus(); // <-- Pone el cursor listo para escribir
        }
      },
      preConfirm: () => {
        if (correoExistente) return correoExistente;

        const inputEl = document.getElementById('swal-input-correo') as HTMLInputElement;
        const correoIngresado = (inputEl?.value || '').trim();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!correoIngresado || !emailRegex.test(correoIngresado)) {
          Swal.showValidationMessage('Por favor ingresa un correo electrónico válido');
          return false;
        }
        return correoIngresado;
      }
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        const correoDestino = result.value;

        const payload: any = {
          cotizacionId: cotizacionIdReal,
          canalEnvio,
          correoDestino,
          ofertasElegidas
        };

        this.isLoading = true;
        this.cotizacionService.enviarPropuestaComercial(payload).subscribe({
          next: (res: any) => {
            this.isLoading = false;
            if (this.projectSeleccionado && !this.projectSeleccionado.correo) {
              this.projectSeleccionado.correo = correoDestino;
            }
            Swal.fire('¡Enviado con Éxito!', res.msg, 'success');
            this.cotizacionSeleccionada.estado = 'enviado';
            this.cotizacionSeleccionada.precioFinalVenta = totalGeneral;
            this.cerrarModal();
          },
          error: (err) => {
            this.isLoading = false;
            console.error(err);
            const msgError = err.error?.msg || 'Hubo un inconveniente al procesar el envío por correo.';
            Swal.fire('Error al enviar', msgError, 'error');
          }
        });
      }
    });
  }


  cerrarModal(): void {
    const modalElement = document.getElementById('editProject');
    if (modalElement) {
      const modal = bootstrap.Modal.getInstance(modalElement);
      if (modal) {
        modal.hide();
      }
    }

    setTimeout(() => {
      const backdrops = document.querySelectorAll('.modal-backdrop');
      backdrops.forEach(backdrop => backdrop.remove());

      document.body.classList.remove('modal-open');
      document.body.style.removeProperty('overflow');
      document.body.style.removeProperty('padding-right');
      document.documentElement.style.removeProperty('overflow');

      this.projectSeleccionado = null;
      this.cotizacionSeleccionada = null;
      this.stepActual = 1;
      this.cotizaciones = [];

      this.refreshProjectList.emit();
      this.closeModal.emit();
    }, 350);
  }



  ngOnDestroy(): void {
    if (this.socketSub) {
      this.socketSub.unsubscribe();
    }
  }
}
