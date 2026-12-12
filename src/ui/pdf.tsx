import PdfRendererView from 'react-native-pdf-renderer';

/** PDF nativ (PDFKit auf iOS, PdfRenderer auf Android), aus einer lokalen Datei. */
export function PdfAnsicht({ pfad, onSeite }: { pfad: string; onSeite?: (seite: number, gesamt: number) => void }) {
  return <PdfRendererView style={{ flex: 1 }} source={pfad} distanceBetweenPages={12} maxZoom={6} onPageChange={(s, g) => onSeite?.(s + 1, g)} />;
}
