import React from 'react';

interface PdfTemplateProps {
  client: any;
  cart: any[];
  subtotal: number;
  discount: number;
  iva: number;
  total: number;
  shippingType: 'ciudad' | 'interior';
  cotNumber: string;
  /** Enlace dinamico de Recurrente con el total exacto de la cotizacion. */
  paymentLink?: string;
}

export const PdfTemplate: React.FC<PdfTemplateProps> = ({ client, cart, subtotal, discount, iva, total, shippingType, cotNumber, paymentLink }) => {
  const getCloudinaryUrl = (codigo: string, producto: string) => {
    const formattedCode = codigo.toLowerCase().replace(/-/g, '_');
    const formattedName = producto.toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    return `https://res.cloudinary.com/dhew6sfwc/image/upload/v1/${formattedCode}_${formattedName}.jpg`;
  };

  const getProductImage = (producto: any) => {
    // Ofertas usan imagen local (webp) en /ofertas/*
    if (typeof producto?.imagen === 'string' && producto.imagen.trim().length > 0) {
      return producto.imagen;
    }

    // Fallback para catálogo normal
    if (typeof producto?.codigo === 'string' && typeof producto?.producto === 'string') {
      return getCloudinaryUrl(producto.codigo, producto.producto);
    }

    return '';
  };

  // SISTEMA DE PAGINACIÓN INTELIGENTE Y SEGURO
  const ITEMS_FIRST_ONLY_PAGE = 7; // Si solo hay 1 página (tiene header grande, totales y footer)
  const ITEMS_FIRST_PAGE = 12; // Si hay múltiples páginas, la primera tiene header grande pero NO footer
  const ITEMS_MIDDLE_PAGE = 16; // Páginas intermedias (mini header, sin footer)
  const ITEMS_LAST_PAGE = 6; // Última página (mini header, totales, footer)

  const cartChunks = [];
  let remaining = [...cart];

  // Caso 1: Todo cabe en una sola página (Primera y Última a la vez)
  if (remaining.length <= ITEMS_FIRST_ONLY_PAGE) {
    cartChunks.push(remaining);
    remaining = [];
  } 
  // Caso 2: Múltiples páginas
  else {
    // Llenar la primera página. Aseguramos dejar al menos 1 item para las siguientes páginas.
    let takeFirst = Math.min(ITEMS_FIRST_PAGE, remaining.length - 1);
    cartChunks.push(remaining.slice(0, takeFirst));
    remaining = remaining.slice(takeFirst);

    // Llenar páginas intermedias y la última
    while (remaining.length > 0) {
      if (remaining.length <= ITEMS_LAST_PAGE) {
        // Cabe perfectamente en la última página
        cartChunks.push(remaining);
        break;
      } else {
        // Llenar una página intermedia. Aseguramos dejar al menos 1 item para la última página.
        let takeMiddle = Math.min(ITEMS_MIDDLE_PAGE, remaining.length - 1);
        cartChunks.push(remaining.slice(0, takeMiddle));
        remaining = remaining.slice(takeMiddle);
      }
    }
  }

  // Paginación del Anexo Visual
  const anexoChunks = [];
  for (let i = 0; i < cart.length; i += 6) {
    anexoChunks.push(cart.slice(i, i + 6));
  }

  return (
    <div id="pdf-template" className="flex flex-col gap-8">
      
      {/* RENDERIZADO DE PÁGINAS DE LA COTIZACIÓN */}
      {cartChunks.map((chunk, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === cartChunks.length - 1;

        return (
          <div key={`page-${pageIndex}`} className="pdf-section w-[794px] h-[1123px] bg-white text-slate-800 font-sans mx-auto shadow-2xl flex flex-col relative overflow-hidden shrink-0">
            
            {/* HEADER CORPORATIVO (Solo página 1) */}
            {isFirstPage && (
              <div className="bg-slate-900 text-white px-10 py-8 relative shrink-0">
                <div className="absolute top-0 right-0 w-64 h-full bg-indigo-600 opacity-20 transform skew-x-12 translate-x-10"></div>
                <div className="flex justify-between items-center relative z-10">
                  <div>
                    <h1 className="text-5xl font-black tracking-tighter mb-1">CYLO</h1>
                    <h2 className="text-[10px] font-bold tracking-[0.3em] text-indigo-300">UN ENFOQUE ECOLÓGICO</h2>
                  </div>
                  <div className="text-right">
                    <h3 className="text-2xl font-light text-slate-300 tracking-wider">COTIZACIÓN</h3>
                    <p className="font-mono font-bold text-indigo-400 mt-1">{cotNumber}</p>
                  </div>
                </div>
              </div>
            )}

            {/* MINI HEADER (Páginas siguientes) */}
            {!isFirstPage && (
              <div className="bg-slate-900 text-white px-10 py-4 flex justify-between items-center shrink-0">
                 <span className="font-bold tracking-wider">CYLO - COTIZACIÓN {cotNumber}</span>
                 <span className="text-xs text-slate-300">Página {pageIndex + 1} de {cartChunks.length}</span>
              </div>
            )}

            {/* METADATOS DEL CLIENTE (Solo página 1) */}
            {isFirstPage && (
              <div className="px-10 py-6 bg-slate-50 border-b border-slate-200 flex justify-between shrink-0">
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Preparado para</p>
                  <p className="font-bold text-slate-900 text-lg">{client.name || 'Cliente de Mostrador'}</p>
                  {client.address && <p className="text-xs text-slate-600">{client.address}</p>}
                  <p className="text-xs text-slate-600 font-mono">NIT: {client.nit || 'C/F'}</p>
                </div>
                <div className="space-y-1 text-right">
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Detalles</p>
                  <p className="text-xs text-slate-600"><span className="font-semibold text-slate-900">Fecha:</span> {new Date().toLocaleDateString('es-GT')}</p>
                  <p className="text-xs text-slate-600"><span className="font-semibold text-slate-900">Asesor:</span> CYLO GUATEMALA</p>
                  <p className="text-xs text-slate-600"><span className="font-semibold text-slate-900">Entrega:</span> {client.deliveryTime || 'Inmediato'}</p>
                </div>
              </div>
            )}

            {/* TABLA DE PRODUCTOS */}
            <div className="px-10 py-8 flex-grow">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b-2 border-slate-900 text-xs uppercase tracking-wider text-slate-900">
                    <th className="py-3 px-2 font-black w-[15%]">SKU</th>
                    <th className="py-3 px-2 font-black w-[35%]">Producto</th>
                    <th className="py-3 px-2 text-center font-black w-[10%]">U/Caja</th>
                    <th className="py-3 px-2 text-center font-black w-[10%]">Cant.</th>
                    <th className="py-3 px-2 text-right font-black w-[15%]">Precio</th>
                    <th className="py-3 px-2 text-right font-black w-[15%]">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chunk.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-4 px-2 font-mono text-xs text-slate-500">{item.producto.codigo}</td>
                      <td className="py-4 px-2 font-semibold text-slate-800 text-xs pr-4">{item.producto.producto}</td>
                      <td className="py-4 px-2 text-center text-xs text-slate-500">{item.producto.unidades || 1}</td>
                      <td className="py-4 px-2 text-center font-medium text-slate-700">{item.cantidad}</td>
                      <td className="py-4 px-2 text-right text-slate-600">Q{item.unitPrice.toFixed(2)}</td>
                      <td className="py-4 px-2 text-right font-bold text-slate-900">Q{(item.unitPrice * item.cantidad).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* TOTALES (Solo última página) */}
              {isLastPage && (
                <div className="flex justify-end mt-6">
                  <div className="w-[280px] bg-slate-50 p-4 rounded-xl border border-slate-200">
                    {discount > 0 && (
                      <>
                        <div className="flex justify-between py-1 text-xs">
                          <span className="text-slate-500">Subtotal</span>
                          <span className="font-semibold">Q{subtotal.toFixed(2)}</span>
                        </div><div className="flex justify-between py-1 text-xs text-emerald-600">
                          <span className="font-bold">Descuento</span>
                          <span className="font-bold">- Q{discount.toFixed(2)}</span>
                        </div>
                      </>
                    )}
                    {iva > 0 && (
                      <div className="flex justify-between py-1 text-xs">
                        <span className="text-slate-500">IVA (5%)</span>
                        <span className="font-semibold">Q{iva.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-3 mt-2 border-t border-slate-300 text-lg font-black text-slate-900">
                      <span>TOTAL</span>
                      <span>Q{total.toFixed(2)}</span>
                    </div>
                    <p className="text-[9px] text-right text-slate-400 mt-1 uppercase">
                      {iva > 0 ? '* Factura con IVA 5% - Env\u00EDo gratis' : '* Env\u00EDo gratis incluido'}
                    </p>
                  </div>
                </div>
              )}
            </div>
            
            {/* FOOTER CONDICIONES (Solo última página) */}
            {isLastPage && (
              <div className="mt-auto shrink-0">
                <div className="bg-slate-900 text-white px-10 py-6 grid grid-cols-2 gap-8 text-[10px]">
                  <div>
                    <h4 className="font-bold uppercase tracking-wider text-indigo-400 mb-2">Términos y Beneficios</h4>
                    <ul className="space-y-1 text-slate-300 opacity-90 list-disc list-inside">
                      <li>Envío sin costo adicional.</li>
                      <li>Entrega de 24 a 72 horas.</li>
                      <li>Envío EXPRESS en Ciudad Capital.</li>
                      <li>Asistencia y monitoreo de pedido.</li>
                      <li className="text-yellow-400 mt-2 italic list-none">Pedido en ruta posterior a pago.</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-bold uppercase tracking-wider text-indigo-400 mb-2">Métodos de Pago</h4>
                    <div className="grid grid-cols-2 gap-2 text-slate-300 opacity-90">
                      <div>
                        <p className="font-bold text-white">Bco. Industrial</p>
                        <p>7173380515 (Mon)</p>
                      </div>
                      <div>
                        <p className="font-bold text-white">BAC Credomatic</p>
                        <p>972581508 (Aho)</p>
                      </div>
                      <div>
                        <p className="font-bold text-white">Banrural</p>
                        <p>3541017532 (Mon)</p>
                      </div>
                      <div>
                        <p className="font-bold text-white">Tarjeta Vía Link</p>
                        <p>Zigi o Recurrente</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* PÁGINA DE FORMAS DE PAGO (siempre, despues de la cotizacion) */}
      <div className="pdf-section w-[794px] h-[1123px] bg-white text-slate-800 font-sans mx-auto shadow-2xl flex flex-col relative overflow-hidden shrink-0">
        <div className="bg-slate-900 text-white px-10 py-8 relative shrink-0">
          <div className="absolute top-0 right-0 w-64 h-full bg-indigo-600 opacity-20 transform skew-x-12 translate-x-10"></div>
          <div className="flex justify-between items-center relative z-10">
            <div>
              <h3 className="text-4xl font-black tracking-tighter mb-1">FORMAS DE PAGO</h3>
              <h4 className="text-[10px] font-bold tracking-[0.3em] text-indigo-300">
                PAGA TU COTIZACION DE FORMA SEGURA
              </h4>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-widest text-slate-400">Cotizacion</p>
              <p className="font-mono font-bold text-indigo-400 mt-1">{cotNumber}</p>
            </div>
          </div>
        </div>

        <div className="px-10 py-9 flex-grow">
          <div className="text-center pb-7 mb-7 border-b border-slate-200">
            <p className="text-[10px] uppercase tracking-[0.3em] text-slate-400 font-bold">Total a pagar</p>
            <p className="text-5xl font-black text-slate-900 mt-2">Q{total.toFixed(2)}</p>
            <p className="text-[10px] text-slate-500 mt-2">
              {iva > 0 ? 'Incluye IVA 5% · Envio gratis' : 'Envio gratis incluido'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6">
            {/* Recurrente: enlace personalizado con el total */}
            <div className="border border-slate-200 rounded-2xl p-6 flex flex-col bg-slate-50/60">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-500">Pago con tarjeta</p>
              <h4 className="text-xl font-black text-slate-900 mt-1 mb-2">Recurrente</h4>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Abre este enlace (o escribelo en tu navegador) para pagar el total exacto con tarjeta de
                credito o debito:
              </p>
              <p className="mt-3 mb-3 text-[9px] font-mono text-indigo-700 bg-white border border-indigo-100 rounded-lg p-3 leading-relaxed">
                <span className="block">https://app.recurrente.com/s/ac_x4al09jr/pagar/</span>
                <span className="block font-bold">{total.toFixed(2)}/GTQ</span>
              </p>
              <p className="mt-auto text-[9px] text-slate-500 leading-relaxed">
                Pago procesado por Recurrente. Al finalizar, envia tu comprobante al
                <span className="font-bold text-slate-700"> +502 4054-5591</span>.
              </p>
            </div>

            {/* ZIGI: solo el QR */}
            <div className="border border-slate-200 rounded-2xl p-6 flex flex-col items-center text-center bg-white">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-500">Pago con QR</p>
              <h4 className="text-xl font-black text-slate-900 mt-1 mb-3">ZIGI · Banco Industrial</h4>
              <div className="w-[210px] h-[210px] flex items-center justify-center">
                <img src="/zigi-qr.png" alt="QR de ZIGI" className="max-h-full max-w-full object-contain" />
              </div>
              <p className="text-[10px] text-slate-600 leading-relaxed mt-3">
                Escanea el QR con tu app <strong>Zigi</strong>. El monto es libre:
                ingresa <strong>Q{total.toFixed(2)}</strong> y confirma.
              </p>
            </div>
          </div>

          <div className="mt-7 bg-slate-50 border border-slate-200 rounded-xl px-5 py-3 text-[10px] text-slate-500 leading-relaxed">
            <strong className="text-slate-700">Importante:</strong> el pedido entra en ruta despues de
            confirmado el pago. Envia siempre tu comprobante al WhatsApp
            <strong className="text-slate-700"> +502 4054-5591</strong> indicando tu nombre y el numero de
            cotizacion <strong className="text-slate-700">{cotNumber}</strong>.
          </div>
        </div>

        <div className="mt-auto bg-slate-900 text-white px-10 py-5 flex justify-between items-center text-[10px] shrink-0">
          <span className="font-bold tracking-wider">CYLO GUATEMALA</span>
          <span className="text-slate-300">Envio gratis · Factura disponible · +502 4054-5591</span>
        </div>
      </div>

      {/* RENDERIZADO DE PÁGINAS DEL ANEXO VISUAL */}
      {anexoChunks.length > 0 && anexoChunks.map((chunk, pageIndex) => (
        <div key={`anexo-${pageIndex}`} className="pdf-section w-[794px] h-[1123px] bg-white text-slate-800 font-sans mx-auto shadow-2xl flex flex-col relative overflow-hidden shrink-0">
          
          {/* HEADER DEL ANEXO */}
          <div className="bg-slate-900 text-white px-10 py-8 relative shrink-0">
            <div className="absolute top-0 right-0 w-64 h-full bg-indigo-600 opacity-20 transform skew-x-12 translate-x-10"></div>
            <div className="flex justify-between items-center relative z-10">
              <div>
                <h3 className="text-4xl font-black tracking-tighter mb-1">ANEXO VISUAL</h3>
                <h4 className="text-[10px] font-bold tracking-[0.3em] text-indigo-300">
                  CATÁLOGO DE PRODUCTOS COTIZADOS {anexoChunks.length > 1 ? `(Pt. ${pageIndex + 1})` : ''}
                </h4>
              </div>
              <div className="text-right">
                <p className="font-mono font-bold text-indigo-400 mt-1">{cotNumber}</p>
              </div>
            </div>
          </div>

          {/* GRID DE IMÁGENES GRANDES — 6 por pagina, altura fija para no desbordar el A4 */}
            <div className="px-10 py-8 flex-grow">
              <div className="grid grid-cols-2 gap-x-8 gap-y-5 content-start">
                {chunk.map((item, idx) => {
                  const imgSrc = getProductImage(item.producto);
                  const isRemote = typeof imgSrc === 'string' && imgSrc.startsWith('http');

                  return (
                    <div key={idx} className="flex flex-col items-center h-[282px] overflow-hidden">
                      <div className="h-[192px] w-full bg-white border border-slate-200 rounded-2xl p-3 shadow-sm flex items-center justify-center mb-2.5 relative shrink-0">
                        <img
                          src={imgSrc}
                          alt=""
                          className="max-h-full max-w-full object-contain mix-blend-multiply"
                          crossOrigin={isRemote ? 'anonymous' : undefined}
                        />
                      </div>
                      <p
                        className="text-xs font-bold text-slate-800 text-center uppercase tracking-wide leading-snug overflow-hidden"
                        style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', minHeight: '2.4em' }}
                      >
                        {item.producto.producto}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 mt-1">{item.producto.codigo}</p>
                    </div>
                  );
                })}
              </div>
            </div>

          <div className="mt-auto bg-slate-900 h-6 w-full shrink-0"></div>
        </div>
      ))}
    </div>
  );
};
