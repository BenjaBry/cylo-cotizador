import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

type PdfLink = {
  url: string;
  /** Coordenadas en px CSS, relativas a la seccion capturada (794 px de ancho). */
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * Recolecta los elementos marcados con `data-pdf-link`. html2canvas rasteriza
 * el texto, asi que esos enlaces se ocultan al capturar y despues se dibujan
 * como texto real de PDF (seleccionable) con una anotacion de enlace encima.
 */
const collectLinks = (el: HTMLElement): PdfLink[] => {
  const base = el.getBoundingClientRect();
  return Array.from(el.querySelectorAll<HTMLElement>('[data-pdf-link]'))
    .map(node => {
      const r = node.getBoundingClientRect();
      return {
        url: (node.getAttribute('data-pdf-link') || node.textContent || '').trim(),
        x: r.left - base.left,
        y: r.top - base.top,
        w: r.width,
        h: r.height,
      };
    })
    .filter(link => link.url.length > 0 && link.w > 0 && link.h > 0);
};

export const generatePDF = async (elementId: string, fileName: string) => {
  const element = document.getElementById(elementId);
  const scaleWrapper = document.getElementById('pdf-scale-wrapper');

  if (!element) {
    console.error(`Element with id ${elementId} not found`);
    return;
  }

  let originalTransform = '';
  let originalTransition = '';
  let originalZoom = '';

  if (scaleWrapper) {
    originalTransform = scaleWrapper.style.transform;
    originalTransition = scaleWrapper.style.transition;
    originalZoom = scaleWrapper.style.zoom;
    // Quitamos transición y escala (transform o zoom) para capturar a tamaño real
    scaleWrapper.style.transition = 'none';
    scaleWrapper.style.transform = 'none';
    scaleWrapper.style.zoom = '1';
  }

  // Pequeña pausa para asegurar que el navegador recalculó los espacios en blanco sin la escala
  await new Promise(resolve => setTimeout(resolve, 100));

  // Elementos cuyo texto se convierte en texto real dentro del PDF.
  const linkNodes = Array.from(
    element.querySelectorAll<HTMLElement>('[data-pdf-link]')
  );

  try {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    // Cada seccion mide 794 px CSS de ancho y se dibuja a 210 mm.
    const pxToMm = pdfWidth / 794;

    // Buscamos todas las secciones que deben ir en páginas separadas
    const sections = element.querySelectorAll('.pdf-section');
    const targetElements = sections.length > 0 ? Array.from(sections) : [element];

    let isFirstPage = true;

    for (const targetEl of targetElements) {
      const links = collectLinks(targetEl as HTMLElement);

      // Ocultamos el texto rasterizado de los enlaces: abajo se dibuja nítido.
      linkNodes.forEach(node => {
        node.dataset.originalColor = node.style.color;
        node.style.color = 'transparent';
      });

      let canvas: HTMLCanvasElement;
      try {
        canvas = await html2canvas(targetEl as HTMLElement, {
          scale: 2, // Alta resolución
          useCORS: true, // Permitir imágenes de Cloudinary
          logging: false,
          backgroundColor: '#ffffff',
          windowWidth: 794,
          width: 794
        });
      } finally {
        linkNodes.forEach(node => {
          node.style.color = node.dataset.originalColor || '';
        });
      }

      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      let position = 0;
      let heightLeft = pdfHeight;

      // Si no es la primera página del PDF total, agregamos una nueva
      if (!isFirstPage) {
        pdf.addPage();
      }
      isFirstPage = false;

      // Imprimimos el primer chunk de esta sección
      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;
      position -= pageHeight;

      // Enlaces: texto real (seleccionable) + zona clicable.
      links.forEach(link => {
        const boxX = link.x * pxToMm;
        const boxY = link.y * pxToMm;
        const boxW = link.w * pxToMm;
        const boxH = link.h * pxToMm;
        const padding = 1.4;

        pdf.link(boxX, boxY, boxW, boxH, { url: link.url });

        pdf.setFont('courier', 'normal');
        let size = 5.4;
        pdf.setFontSize(size);
        while (size > 3 && pdf.getTextWidth(link.url) > boxW - padding * 2) {
          size -= 0.2;
          pdf.setFontSize(size);
        }
        const textWidth = pdf.getTextWidth(link.url);
        pdf.setTextColor(67, 56, 202);
        pdf.text(link.url, boxX + (boxW - textWidth) / 2, boxY + boxH / 2, {
          baseline: 'middle',
        });
        pdf.setTextColor(0, 0, 0);
      });

      // Multipage logic para secciones que miden más de 1 página (tolerancia 2mm)
      while (heightLeft > 2) {
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
        heightLeft -= pageHeight;
        position -= pageHeight;
      }
    }

    pdf.save(`${fileName}.pdf`);
  } catch (error) {
    console.error("Error generating PDF", error);
  } finally {
    linkNodes.forEach(node => {
      node.style.color = node.dataset.originalColor || '';
    });
    if (scaleWrapper) {
      scaleWrapper.style.transform = originalTransform;
      scaleWrapper.style.zoom = originalZoom;
      // Pequeña pausa para devolver la transición y que no anime el regreso
      setTimeout(() => {
        scaleWrapper.style.transition = originalTransition;
      }, 50);
    }
  }
};
