'use client';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Image from 'next/image';
import { Search, Plus, Trash2, FileDown, LogOut, Package, X, Moon, Sun, Filter, Save, MessageCircle, FileSpreadsheet, Copy } from 'lucide-react';
import productosData from '@/data/productos.json';
import ofertasData from '@/data/ofertas.json';
import { generatePDF } from '@/utils/generatePDF';
import { PdfTemplate } from '@/components/PdfTemplate';

// --- TYPES ---
/** Tope por cobro con tarjeta en la cuenta de Recurrente (Q25,000). */
const LIMITE_RECURRENTE = 25000;

interface Producto {
  codigo: string;
  producto: string;
  precio_unitario: number;
  precio_interior?: number;
  precio_ciudad?: number;
  descuento_ciudad?: number;
  unidades?: number;
  imagen?: string;
  esOferta?: boolean;
  disponible?: number;
}

interface CartItem {
  producto: Producto;
  cantidad: number;
  unitPrice: number;
  /** 'paq' = cantidad en presentaciones (precio por paquete);
   *  'uds' = cantidad en unidades sueltas (precio unitario). */
  modo?: 'paq' | 'uds';
}

export default function Home() {
  // --- STATES ---
  const [isAuth, setIsAuth] = useState(false);
  const [password, setPassword] = useState('');
  const [darkMode, setDarkMode] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('TODO');
  const [shippingType, setShippingType] = useState<'interior' | 'ciudad'>('interior');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [client, setClient] = useState({ name: '', nit: '', address: '', deliveryTime: '' });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string, visible: boolean }>({ msg: '', visible: false });
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [payUrl, setPayUrl] = useState('');
  const [payForTotal, setPayForTotal] = useState<number | null>(null);
  const [payLoading, setPayLoading] = useState(false);
  const [payError, setPayError] = useState('');
  const [payQr, setPayQr] = useState('');

  // --- INIT & PERSISTENCE ---
  useEffect(() => {
    const savedCart = localStorage.getItem('cylo_cart');
    if (savedCart) setCart(JSON.parse(savedCart));
    const savedTheme = localStorage.getItem('cylo_theme');
    if (savedTheme === 'dark') setDarkMode(true);
  }, []);

  useEffect(() => {
    if (cart.length > 0) localStorage.setItem('cylo_cart', JSON.stringify(cart));
    else localStorage.removeItem('cylo_cart');
  }, [cart]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('cylo_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('cylo_theme', 'light');
    }
  }, [darkMode]);

  // --- KEYBOARD SHORTCUTS ---
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const productos: Producto[] = useMemo(() => {
    const catalogo = (productosData as any[]).map(p => ({
      ...p,
      precio_interior: p.precio_interior || p.precio_unitario,
      precio_ciudad: p.precio_ciudad || p.precio_unitario,
      descuento_ciudad: p.descuento_ciudad || 0,
      unidades: p.unidades || 1,
    }));
    const ofertas = (ofertasData as any[]).map(o => ({
      codigo: o.codigo,
      producto: o.producto,
      precio_unitario: o.precio_unitario,
      precio_interior: o.precio_unitario,
      precio_ciudad: o.precio_unitario,
      descuento_ciudad: 0,
      unidades: 1,
      disponible: o.disponible,
      imagen: o.imagen,
      esOferta: true,
    }));
    return [...ofertas, ...catalogo];
  }, []);

  const categories = ['OFERTAS', 'TODO', 'VASOS', 'CONTENEDORES', 'PLATOS', 'CUBIERTOS', 'BOLSAS', 'OTROS'];

  const filteredProducts = useMemo(() => {
    return productos.filter(p => {
      const prodStr = (p.producto || '').toLowerCase();
      const codStr = (p.codigo || '').toLowerCase();
      const searchStr = search.toLowerCase();
      const matchesSearch = prodStr.includes(searchStr) || codStr.includes(searchStr);
      
      let matchesCategory = false;
      if (categoryFilter === 'TODO') matchesCategory = true;
      else if (categoryFilter === 'OFERTAS' && p.esOferta) matchesCategory = true;
      else if (categoryFilter === 'VASOS' && prodStr.includes('vaso')) matchesCategory = true;
      else if (categoryFilter === 'CONTENEDORES' && prodStr.includes('contenedor')) matchesCategory = true;
      else if (categoryFilter === 'PLATOS' && prodStr.includes('plato')) matchesCategory = true;
      else if (categoryFilter === 'CUBIERTOS' && (prodStr.includes('cubierto') || prodStr.includes('cuchara') || prodStr.includes('tenedor') || prodStr.includes('cuchillo'))) matchesCategory = true;
      else if (categoryFilter === 'BOLSAS' && prodStr.includes('bolsa')) matchesCategory = true;
      else if (categoryFilter === 'OTROS') {
        const isKnown = prodStr.includes('vaso') || prodStr.includes('contenedor') || prodStr.includes('plato') || prodStr.includes('cubierto') || prodStr.includes('cuchara') || prodStr.includes('tenedor') || prodStr.includes('cuchillo') || prodStr.includes('bolsa');
        matchesCategory = !isKnown && !p.esOferta;
      }
      
      return matchesSearch && matchesCategory;
    });
  }, [productos, search, categoryFilter]);

  // --- LOGIC ---
  const showToast = (msg: string) => {
    setToast({ msg, visible: true });
    setTimeout(() => setToast({ msg: '', visible: false }), 3000);
  };

  const addToCart = (producto: Producto) => {
    const basePrice = producto.precio_interior!;
    setCart(prev => {
      const existing = prev.find(item => item.producto.codigo === producto.codigo);
      if (existing) {
        return prev.map(item => item.producto.codigo === producto.codigo ? { ...item, cantidad: item.cantidad + 1, unitPrice: basePrice } : item);
      }
      return [...prev, { producto, cantidad: 1, unitPrice: basePrice }];
    });
    showToast(`Agregado: ${producto.codigo}`);
  };

  const getCloudinaryUrl = (codigo: string, producto: string) => {
    const formattedCode = codigo.toLowerCase().replace(/-/g, '_');
    const formattedName = producto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return `https://res.cloudinary.com/dhew6sfwc/image/upload/v1/${formattedCode}_${formattedName}.jpg`;
  };

  const getProductImage = (p: Producto) => p.imagen || getCloudinaryUrl(p.codigo, p.producto);

  // --- PRECIOS POR LINEA (paquetes o unidades sueltas) ---
  const freshOf = (item: CartItem): Producto =>
    productos.find(p => p.codigo === item.producto.codigo) || item.producto;

  /** Precio por presentacion vigente (interior). */
  const presPrice = (item: CartItem) =>
    freshOf(item).precio_interior || item.unitPrice;

  /** Precio por cada unidad que se esta contando en la linea. */
  const lineUnit = (item: CartItem) =>
    item.modo === 'uds'
      ? presPrice(item) / (freshOf(item).unidades || 1)
      : presPrice(item);

  /** Descuento ciudad por cada unidad contada en la linea. */
  const lineDiscount = (item: CartItem) => {
    const per = freshOf(item).descuento_ciudad || 0;
    return item.modo === 'uds' ? per / (freshOf(item).unidades || 1) : per;
  };

  /** Cart con el precio unitario resuelto, para CSV/WhatsApp/PDF. */
  const cartExport = cart.map(it => ({ ...it, unitPrice: lineUnit(it) }));


  // --- FINANCIAL CALCS ---
  const subtotal = cart.reduce((sum, item) => sum + (lineUnit(item) * item.cantidad), 0);

  let discount = 0;
  if (shippingType === 'ciudad') {
    discount = cart.reduce((sum, item) => sum + (lineDiscount(item) * item.cantidad), 0);
  }

  const neto = subtotal - discount;
  // Si el cliente tiene NIT -> requiere factura -> se agrega 5% de IVA (Pequeno Contribuyente).
  const hasNit = String(client.nit || '').replace(/[^0-9A-Za-z]/g, '').length >= 6;
  const iva = hasNit ? neto * 0.05 : 0;
  const total = neto + iva;

  // Recurrente: enlace dinamico de respaldo (funciona aunque no haya API configurada).
  const enlaceRecurrente = total > 0
    ? `https://app.recurrente.com/s/ac_x4al09jr/pagar/${total.toFixed(2)}/GTQ`
    : '';
  const paymentLink = payUrl || enlaceRecurrente;

  // QR del enlace de pago (para escanear sin escribir la URL y evitar el 404).
  useEffect(() => {
    let cancelado = false;
    if (!paymentLink) { setPayQr(''); return; }
    import('qrcode')
      .then(QR => QR.toDataURL(paymentLink, { margin: 0, width: 360, errorCorrectionLevel: 'M' }))
      .then(url => { if (!cancelado) setPayQr(url); })
      .catch(() => { if (!cancelado) setPayQr(''); });
    return () => { cancelado = true; };
  }, [paymentLink]);

  /**
   * Crea un checkout de Recurrente via Cloudflare Pages Function para que el
   * cliente vea el desglose (productos, IVA 5% y comision 5.25% + Q2).
   * Si la funcion no tiene la clave configurada, se usa el enlace dinamico.
   */
  const generarCheckout = async (): Promise<string | null> => {
    if (cart.length === 0 || total <= 0) return payUrl || null;
    if (payUrl && payForTotal === total) return payUrl;
    setPayLoading(true);
    setPayError('');
    // Recurrente limita cada cobro con tarjeta a Q25,000 en esta cuenta.
    if (total > LIMITE_RECURRENTE) {
      setPayUrl('');
      setPayError('limite');
      setPayLoading(false);
      return null;
    }
    try {
      const items = cartExport.map(it => {
        const netoLinea = Math.max(0.01, lineUnit(it) - (shippingType === 'ciudad' ? lineDiscount(it) : 0));
        // Se envia el TOTAL de la linea (cantidad 1) para que el checkout cuadre al
        // centavo con la cotizacion; la cantidad y el precio unitario van en la
        // descripcion, porque redondear el precio unitario desviaba varios quetzales
        // en presentaciones de 300+ unidades.
        return {
          name: it.producto.producto,
          description: `${it.cantidad} ${it.modo === 'uds' ? 'uds' : 'paq'} · ${it.producto.codigo} · Q${(netoLinea * it.cantidad).toFixed(2)}`,
          price: Math.round(netoLinea * it.cantidad * 100) / 100,
          qty: 1,
        };
      });
      const res = await fetch('/api/recurrente-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, skip_iva: !hasNit, expires_in_hours: 720 }),
      });
      const data = await res.json().catch(() => ({}));
      if (data && data.checkout_url) {
        setPayUrl(data.checkout_url);
        setPayForTotal(total);
        return data.checkout_url;
      } else {
        setPayUrl('');
        setPayError(data && data.error ? data.error : 'recurrente');
        return null;
      }
    } catch (e) {
      setPayUrl('');
      setPayError('red');
      return null;
    } finally {
      setPayLoading(false);
    }
  };

  /**
   * Descarga el PDF asegurando que lleve el checkout con desglose. Si aun no
   * existe, se genera aqui y se espera a que el template y el QR lo reflejen
   * (el texto rasterizado no se puede parchear despues).
   */
  const descargarPDF = async () => {
    showToast("Generando PDF Premium...");
    if (!payUrl && total > 0 && total <= LIMITE_RECURRENTE) {
      await generarCheckout();
      for (let i = 0; i < 30; i++) {
        const linkEl = document.querySelector('[data-pdf-link]');
        const linkVal = linkEl ? linkEl.getAttribute('data-pdf-link') || '' : '';
        const qrEl = document.querySelector(
          '.pdf-section img[alt="QR del enlace de pago Recurrente"]'
        ) as HTMLImageElement | null;
        if (linkVal.includes('checkout-session') && qrEl && qrEl.src.startsWith('data:')) break;
        await new Promise(resolve => setTimeout(resolve, 150));
      }
    }
    await generatePDF('pdf-template', cotNumber);
    setShowPreviewModal(false);
  };

  const cotNumber = useMemo(() => {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const aaaa = d.getFullYear();
    const num = String(Math.floor(Math.random() * 9000) + 1000); // 4 dígitos
    return `COT-${dd}${mm}${aaaa}${num}`;
  }, []);

  // --- EXPORTS ---
  const exportToCSV = () => {
    let csv = "DETALLES DE COTIZACION\n\n";
    csv += `No. Cotizacion:,"${cotNumber}"\n`;
    csv += `Cliente:,"${client.name || 'Cliente de Mostrador'}"\n`;
    csv += `NIT:,"${client.nit || 'C/F'}"\n`;
    csv += `Direccion:,"${client.address || 'N/A'}"\n`;
    csv += `Tiempo de entrega:,"${client.deliveryTime || 'Inmediato'}"\n`;
    csv += `Tipo de envio:,"${shippingType === 'ciudad' ? 'Ciudad Capital' : 'Interior de la Republica'}"\n\n`;

    csv += "Codigo,Producto,Cantidad,Modo,Precio Unitario,Subtotal\n";
    cartExport.forEach(item => {
      csv += `${item.producto.codigo},"${item.producto.producto}",${item.cantidad},${item.modo === 'uds' ? 'unidades' : 'paquetes'},Q${item.unitPrice.toFixed(2)},Q${(item.unitPrice * item.cantidad).toFixed(2)}\n`;
    });

    csv += `\n,,,Subtotal (sin IVA):,Q${neto.toFixed(2)}\n`;
    if (iva > 0) csv += `,,,IVA (5%):,Q${iva.toFixed(2)}\n`;
    csv += `,,,Envio:,GRATIS\n`;
    csv += `,,,TOTAL FINAL:,Q${total.toFixed(2)}\n`;

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' }); // BOM para Excel UTF-8
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${cotNumber}.csv`;
    link.click();
    showToast("Exportado a Excel (CSV)");
  };

  const sendWhatsApp = () => {
    let text = `*CYLO GUATEMALA - Cotización ${cotNumber}*\n\n`;
    cartExport.forEach(item => {
      text += `• ${item.cantidad} ${item.modo === 'uds' ? 'uds' : 'paq'} x ${item.producto.codigo} - Q${(item.unitPrice * item.cantidad).toFixed(2)}\n`;
    });
    if (iva > 0) {
      text += `\n*Subtotal (sin IVA): Q${neto.toFixed(2)}*\n*IVA (5%): Q${iva.toFixed(2)}*`;
    }
    text += `\n*TOTAL: Q${total.toFixed(2)}*\n\n*Envío:* GRATIS, incluido en todos los pedidos. ${shippingType === 'ciudad' ? 'Despacho en la capital' : 'Entrega en interior'}`;
    text += `\n\n*Pago con tarjeta (Recurrente):*\n${paymentLink}`;
    text += `\n\n*Pago con ZIGI:* escanea el QR incluido en el PDF de la cotización.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  // --- RENDER ---
  if (!isAuth) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-100">
        <div className="bg-slate-800 p-10 rounded-2xl shadow-2xl w-full max-w-md border border-slate-700/50 backdrop-blur-xl">
          <div className="flex flex-col items-center mb-8">
            <Package className="w-12 h-12 text-indigo-500 mb-4" />
            <h1 className="text-3xl font-black tracking-tight">CYLO <span className="font-light text-indigo-400">ERP</span></h1>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if(password==='CYLO2026') setIsAuth(true); else alert('Denegado'); }} className="space-y-6">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-white"
              placeholder="Clave de acceso segura"
            />
            <button type="submit" className="w-full py-3 px-4 font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg transition-colors">
              Ingresar al Sistema
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className={`min-h-screen font-sans transition-colors duration-300 ${darkMode ? 'bg-slate-900 text-slate-200' : 'bg-[#F8FAFC] text-slate-800'}`}>
      
      {/* HEADER PRINCIPAL */}
      <header className={`h-16 border-b flex items-center justify-between px-6 sticky top-0 z-50 gap-8 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Package className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-black tracking-tight">CYLO <span className="font-light text-slate-400">TopMundial</span></h1>
        </div>

        {/* BUSCADOR EN EL HEADER */}
        <div className="flex-1 max-w-2xl relative">
          <Search className="w-5 h-5 absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-400" />
          <input 
            ref={searchInputRef}
            type="text" 
            placeholder="Buscar SKU o nombre del producto..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full pl-12 pr-4 py-2 text-sm border rounded-full focus:ring-2 focus:ring-indigo-500 outline-none transition-all shadow-sm ${darkMode ? 'bg-slate-950/50 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
          />
        </div>

        <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full text-xs font-semibold">
              <kbd className="font-mono text-indigo-500">/</kbd> <span className="opacity-70">para buscar</span>
            </div>
            <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 transition">
              {darkMode ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
            </button>
            <button onClick={() => setIsAuth(false)} className="text-red-500 hover:text-red-600 transition">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
      </header>

      {/* MAIN LAYOUT */}
      <div className="max-w-[1800px] mx-auto p-2 sm:p-6 flex flex-col xl:flex-row gap-6 xl:h-[calc(100vh-4rem)]">
        
        {/* LEFT COLUMN: DataGrid */}
        <div className={`flex-1 flex flex-col rounded-2xl border shadow-sm overflow-hidden min-h-[500px] xl:min-h-0 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>

          
          {/* Toolbar de Categorías */}
          <div className={`p-4 border-b flex gap-2 overflow-x-auto custom-scrollbar ${darkMode ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              {categories.map(cat => (
                <button 
                  key={cat} 
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap transition-colors ${categoryFilter === cat ? (cat === 'OFERTAS' ? 'bg-amber-500 text-white shadow-md' : 'bg-indigo-600 text-white shadow-md') : (darkMode ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200')}`}
                >
                  {cat}
                </button>
              ))}
            </div>

          {/* Table */}
          <div className="flex-1 overflow-auto custom-scrollbar relative">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className={`sticky top-0 z-10 backdrop-blur-md ${darkMode ? 'bg-slate-900/90 text-slate-400' : 'bg-white/90 text-slate-500'}`}>
                <tr>
                  <th className="px-4 py-3 font-semibold w-12">Img</th>
                  <th className="px-4 py-3 font-semibold w-28">SKU</th>
                  <th className="px-4 py-3 font-semibold">Producto</th>
                   <th className="px-4 py-3 font-semibold w-24 text-center">Unids/Caja</th>
                  <th className="px-4 py-3 font-semibold w-28 text-right">Precio Base</th>
                  <th className="px-4 py-3 font-semibold w-16 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                {filteredProducts.slice(0, 150).map((p, i) => (
                  <tr key={i} className={`group transition-colors ${darkMode ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}>
                    <td className="px-4 py-2">
                      <div 
                        className={`w-10 h-10 rounded-lg flex items-center justify-center overflow-hidden relative cursor-pointer border shadow-sm ${p.esOferta ? 'ring-2 ring-amber-400 border-amber-300' : (darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200')}`}
                        onClick={() => setSelectedImage(getProductImage(p))}
                      >
                        <Image src={getProductImage(p)} alt="IMG" fill style={{ objectFit: 'contain' }} unoptimized className="opacity-80 group-hover:opacity-100 transition-opacity group-hover:scale-110 duration-300" />
                      </div>
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] opacity-70">
                      <span className="block">{p.codigo}</span>
                      {p.esOferta && <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-bold tracking-wide">OFERTA</span>}
                    </td>
                    <td className="px-4 py-2 font-medium whitespace-normal min-w-[200px] text-xs leading-snug">{p.producto}</td>
                    <td className="px-4 py-2 text-center text-xs">
                      {p.esOferta
                        ? <span className="text-amber-600 font-bold">{p.disponible} disp.</span>
                        : <span className="opacity-70">{p.unidades}</span>}
                    </td>
                    <td className="px-4 py-2 font-bold text-right text-xs">
                      Q{p.precio_interior?.toFixed(2)}
                      {p.esOferta
                        ? <span className="block text-[9px] font-normal opacity-60">c/u</span>
                        : <span className="block text-[9px] font-normal opacity-60">{(p.unidades || 1) > 1 ? 'por paq' : 'c/u'}</span>}
                    </td>
                    <td className="px-4 py-2 text-center">
                      <button 
                        onClick={() => addToCart(p)}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT COLUMN: Quotation Builder */}
        <div className={`w-full xl:w-[450px] xl:flex-shrink-0 flex flex-col rounded-2xl border shadow-lg ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
          
          {/* Tabs Envio */}
          <div className="flex p-1.5 gap-2 border-b border-slate-200 dark:border-slate-800">
            <button 
              onClick={() => setShippingType('interior')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${shippingType === 'interior' ? 'bg-slate-800 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              Envío Interior (Precio Base)
            </button>
            <button 
              onClick={() => setShippingType('ciudad')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${shippingType === 'ciudad' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              Envío Capital (Descuento)
            </button>
          </div>

          {/* Client Form */}
          <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="Nombre de Cliente" value={client.name} onChange={e => setClient({...client, name: e.target.value})} className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:ring-2 focus:ring-indigo-500 outline-none ${darkMode ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              <input type="text" placeholder="NIT" value={client.nit} onChange={e => setClient({...client, nit: e.target.value})} className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:ring-2 focus:ring-indigo-500 outline-none ${darkMode ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="Dirección Entrega" value={client.address} onChange={e => setClient({...client, address: e.target.value})} className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:ring-2 focus:ring-indigo-500 outline-none ${darkMode ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              <input type="text" placeholder="Tiempo (ej. 24hrs)" value={client.deliveryTime} onChange={e => setClient({...client, deliveryTime: e.target.value})} className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:ring-2 focus:ring-indigo-500 outline-none ${darkMode ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
            </div>
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-auto px-2 py-2 custom-scrollbar">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center opacity-40">
                <Search className="w-10 h-10 mb-2" />
                <p className="text-xs">Sin líneas de cotización</p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {cart.map((item, idx) => (
                  <li key={idx} className={`px-2 py-1.5 rounded-lg border ${darkMode ? 'bg-slate-800/50 border-slate-700/50' : 'bg-white border-slate-100 shadow-sm'}`}>
                    {/* linea 1: nombre + total + borrar */}
                    <div className="flex items-center gap-2">
                      <p className="flex-1 min-w-0 font-semibold text-[11px] leading-tight truncate" title={item.producto.producto}>{item.producto.producto}</p>
                      <span className="font-black text-[11px] whitespace-nowrap">Q{(lineUnit(item) * item.cantidad).toFixed(2)}</span>
                      <button onClick={() => setCart(cart.filter(c => c.producto.codigo !== item.producto.codigo))} className="text-red-500 opacity-50 hover:opacity-100 p-0.5 transition-opacity shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {/* linea 2: sku + controles de cantidad */}
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[9px] opacity-50 font-mono truncate min-w-0 flex-1" title={`${item.producto.codigo}${!item.producto.esOferta && (item.producto.unidades || 1) > 1 ? ` · 1 paq = ${item.producto.unidades} uds` : ''}`}>
                        {item.producto.codigo}
                      </span>
                      {!item.producto.esOferta && (item.producto.unidades || 1) > 1 && (
                        <div className="flex rounded-md overflow-hidden border border-slate-300 dark:border-slate-600 text-[8px] font-bold shrink-0">
                          <button
                            type="button"
                            title="Cantidad en paquetes (precio por presentación)"
                            onClick={() => setCart(cart.map(c => c.producto.codigo === item.producto.codigo ? { ...c, modo: 'paq' } : c))}
                            className={`px-1.5 py-0.5 transition-colors ${item.modo !== 'uds' ? 'bg-indigo-600 text-white' : 'bg-slate-50 dark:bg-slate-900 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                          >
                            PAQ
                          </button>
                          <button
                            type="button"
                            title="Cantidad en unidades sueltas (precio unitario)"
                            onClick={() => setCart(cart.map(c => c.producto.codigo === item.producto.codigo ? { ...c, modo: 'uds' } : c))}
                            className={`px-1.5 py-0.5 transition-colors ${item.modo === 'uds' ? 'bg-indigo-600 text-white' : 'bg-slate-50 dark:bg-slate-900 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                          >
                            UDS
                          </button>
                        </div>
                      )}
                      <input 
                        type="number" min="1" value={item.cantidad} 
                        onChange={(e) => setCart(cart.map(c => c.producto.codigo === item.producto.codigo ? {...c, cantidad: Math.max(1, parseInt(e.target.value)||1)} : c))}
                        className={`w-11 px-1 py-0.5 text-center border rounded-md text-[10px] outline-none focus:ring-1 shrink-0 ${darkMode ? 'bg-slate-900 border-slate-600' : 'bg-slate-50 border-slate-300'}`}
                      />
                      <span className="text-[10px] font-bold opacity-80 whitespace-nowrap shrink-0">
                        Q{lineUnit(item).toFixed(2)}
                        <span className="ml-0.5 text-[8px] font-normal opacity-60">{item.modo === 'uds' ? 'c/u' : (item.producto.esOferta ? 'c/u' : '/paq')}</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Checkout Footer */}
          <div className={`px-3 py-2.5 rounded-b-2xl border-t ${darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            
            <div className="space-y-1 text-xs mb-2">
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Subtotal</span>
                <span>Q{subtotal.toFixed(2)}</span>
              </div>
              {Math.abs(discount) > 0.005 && (
                <div className={`flex justify-between font-bold ${discount > 0 ? 'text-green-500' : 'text-amber-500'}`}>
                  <span>{discount > 0 ? 'Descuento Ciudad' : 'Ajuste Ciudad'}</span>
                  <span>{discount > 0 ? '-' : '+'} Q{Math.abs(discount).toFixed(2)}</span>
                </div>
              )}
              {iva > 0 && (
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">IVA (5%)</span>
                  <span>Q{iva.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-black pt-1.5 border-t border-slate-200 dark:border-slate-700">
                <span>TOTAL</span>
                <span className="text-indigo-600 dark:text-indigo-400">Q{total.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-between items-center mb-2">
              <p className="text-[9px] text-green-500 font-bold uppercase tracking-wider">
                {iva > 0 ? 'Factura con IVA 5%' : 'Env\u00EDo gratis en todo pedido'}
              </p>
              <div className="flex gap-2">
                <button onClick={exportToCSV} title="Exportar CSV" className="p-1.5 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 transition"><FileSpreadsheet className="w-4 h-4"/></button>
                <button onClick={sendWhatsApp} title="Enviar WhatsApp" className="p-1.5 rounded-lg bg-green-500 text-white hover:bg-green-600 transition"><MessageCircle className="w-4 h-4"/></button>
              </div>
            </div>

            <button 
              onClick={() => {
                setShowPreviewModal(true);
                generarCheckout();
              }}
              disabled={cart.length === 0}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-500 disabled:opacity-50 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all"
            >
              <FileDown className="w-5 h-5" />
              Ver Vista Previa y Exportar PDF
            </button>
          </div>
        </div>
      </div>

      {/* LIGHTBOX MODAL */}
      {selectedImage && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200" onClick={() => setSelectedImage(null)}>
          <div className="relative w-full max-w-4xl aspect-square md:aspect-video bg-white/5 rounded-2xl overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedImage(null)} className="absolute top-4 right-4 z-10 p-2 bg-black/50 hover:bg-black text-white rounded-full transition-colors"><X className="w-6 h-6" /></button>
            <Image src={selectedImage} alt="Zoom" fill style={{ objectFit: 'contain' }} unoptimized className="animate-in zoom-in-95 duration-300" />
          </div>
        </div>
      )}

      {/* PDF PREVIEW MODAL */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 md:p-8 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-[900px] h-full max-h-[95vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header Modal */}
            <div className="flex justify-between items-center p-6 border-b border-slate-800 bg-slate-950/50">
              <div>
                <h3 className="text-xl font-bold text-white">Vista Previa de Cotización</h3>
                <p className="text-sm text-slate-400">Verifica el diseño premium antes de exportar</p>
              </div>
              <button onClick={() => setShowPreviewModal(false)} className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            {/* Contenedor del PDF con Zoom escalado */}
            <div className="flex-1 overflow-auto bg-slate-800/50 p-8 flex justify-center custom-scrollbar">
              <div id="pdf-scale-wrapper" className="transform scale-[0.6] md:scale-75 lg:scale-90 origin-top bg-transparent relative transition-transform duration-300">
                <PdfTemplate 
                  client={client} 
                  cart={cartExport} 
                  subtotal={subtotal}
                  discount={discount}
                  iva={iva}
                  total={total}
                  shippingType={shippingType}
                  cotNumber={cotNumber}
                  paymentLink={paymentLink}
                  paymentQr={payQr}
                />
              </div>
            </div>
            
            {/* Footer Modal */}
            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-[240px] text-[10px] leading-snug">
                {payLoading && <span className="text-slate-400">Generando checkout de Recurrente con desglose…</span>}
                {!payLoading && payUrl && (
                  <span className="text-emerald-400">Checkout listo: productos + IVA + comisión 5.25% + Q2.</span>
                )}
                {!payLoading && !payUrl && payError === 'limite' && (
                  <span className="text-amber-400">
                    El total (Q{total.toFixed(2)}) supera el límite de Q25,000 por cobro con tarjeta de
                    Recurrente. Cobra por ZIGI o transferencia, o pide ampliar el límite a Recurrente.
                  </span>
                )}
                {!payLoading && !payUrl && payError && payError !== 'limite' && (
                  <span className="text-amber-400">
                    No se pudo generar el checkout con desglose ({payError}). Se usa el enlace de pago directo.
                  </span>
                )}
              </div>
              {payUrl && (
                <a
                  href={payUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
                >
                  Abrir checkout
                </a>
              )}
              <button
                onClick={() => {
                  if (!paymentLink) return;
                  if (navigator.clipboard) navigator.clipboard.writeText(paymentLink);
                  showToast('Enlace de pago Recurrente copiado');
                }}
                className="px-4 py-2 text-xs font-semibold text-indigo-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-2 transition-colors"
                title={paymentLink}
              >
                <Copy className="w-3.5 h-3.5" />
                Copiar enlace
              </button>
              <button onClick={() => setShowPreviewModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors">
                Cancelar
              </button>
              <button onClick={descargarPDF} className="px-8 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-500/30 flex items-center gap-2 transition-transform active:scale-95">
                <FileDown className="w-5 h-5" />
                Confirmar y Descargar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      <div className={`fixed bottom-4 right-4 bg-slate-800 text-white px-4 py-3 rounded-xl shadow-2xl transition-all duration-300 transform flex items-center gap-2 ${toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
        <Save className="w-4 h-4 text-indigo-400" />
        <span className="text-sm font-semibold">{toast.msg}</span>
      </div>

    </div>
  );
}
