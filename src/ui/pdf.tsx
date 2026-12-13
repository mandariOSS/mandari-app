import PdfRendererView from 'react-native-pdf-renderer';

import { useTheme } from '@/design/theme';

/** PDF nativ (PDFKit auf iOS, PdfRenderer auf Android), aus einer lokalen Datei. Seiten weiß auf der Gruppenfläche. */
export function PdfAnsicht({ pfad, onSeite }: { pfad: string; onSeite?: (seite: number, gesamt: number) => void }) {
  const { f } = useTheme();
  return (
    <PdfRendererView
      style={{ flex: 1, backgroundColor: f.gruppe }}
      source={pfad}
      distanceBetweenPages={12}
      maxZoom={6}
      onPageChange={(s, g) => onSeite?.(s + 1, g)}
    />
  );
}
