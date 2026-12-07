// src/components/VisorDeFotos.js
//
// Una foto a pantalla completa, entera (sin recortar), sobre negro. Se pasa a
// las demas deslizando o con las flechas, y se cierra con la X, con el boton
// atras de Android o con Escape en la web.
//
// Ampliar con dos dedos solo funciona en iPhone: lo da el ScrollView de iOS
// sin librerias. En Android haria falta una de gestos y no esta instalada.
//
// Detras de cada foto va un recuadro blanco del tamano exacto en que se ve:
// un PNG sin fondo se veria negro sobre negro. En una foto opaca el blanco
// queda tapado, asi que no hace falta saber si la imagen tiene transparencia.
import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CachedImage from './CachedImage';

// Una foto ajustada a la pantalla sin recortar, con el blanco detras. Hasta
// saber sus medidas se pinta sin el recuadro, a pantalla completa.
function FotoAjustada({ url, ancho, alto, etiqueta }) {
  const [medidas, setMedidas] = useState(null);

  useEffect(() => {
    let vivo = true;
    // Si no se pueden leer las medidas, la foto se ve igual, sin el blanco.
    try {
      Image.getSize(
        url,
        (w, h) => {
          if (vivo && w > 0 && h > 0) setMedidas({ w, h });
        },
        () => {}
      );
    } catch {
      // Se queda sin recuadro.
    }
    return () => {
      vivo = false;
    };
  }, [url]);

  const escala = medidas ? Math.min(ancho / medidas.w, alto / medidas.h) : 1;
  const caja = medidas
    ? { width: medidas.w * escala, height: medidas.h * escala, backgroundColor: '#FFFFFF' }
    : { width: ancho, height: alto };

  return (
    <View style={caja} testID="foto-ajustada">
      <CachedImage
        source={{ uri: url }}
        style={styles.llena}
        resizeMode="contain"
        accessibilityLabel={etiqueta}
      />
    </View>
  );
}

// `fotos`: lista de URLs. `inicial`: la que se toco.
export default function VisorDeFotos({ visible, fotos = [], inicial = 0, onClose }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const [indice, setIndice] = useState(inicial);
  const hayVarias = fotos.length > 1;

  // Al abrir, se coloca en la foto que se toco. Android no respeta
  // `contentOffset`, por eso se hace con scrollTo.
  useEffect(() => {
    if (!visible) return;
    setIndice(inicial);
    const t = setTimeout(
      () => scrollRef.current?.scrollTo({ x: inicial * width, animated: false }),
      0
    );
    return () => clearTimeout(t);
  }, [visible, inicial, width]);

  const irA = (destino) => {
    if (!hayVarias) return;
    const i = (destino + fotos.length) % fotos.length;
    setIndice(i);
    scrollRef.current?.scrollTo({ x: i * width, animated: true });
  };

  // En la web: Escape cierra y las flechas del teclado pasan de foto.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const alPulsar = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowRight') irA(indice + 1);
      if (e.key === 'ArrowLeft') irA(indice - 1);
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  });

  if (!fotos.length) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <View style={styles.fondo}>
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          scrollEnabled={hayVarias}
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: inicial * width, y: 0 }}
          onMomentumScrollEnd={(e) =>
            setIndice(Math.round(e.nativeEvent.contentOffset.x / width))
          }
        >
          {fotos.map((url, i) => (
            <ScrollView
              key={`${url}-${i}`}
              style={{ width, height }}
              contentContainerStyle={styles.pagina}
              maximumZoomScale={3}
              minimumZoomScale={1}
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <FotoAjustada
                url={url}
                ancho={width}
                alto={height}
                etiqueta={`Foto ${i + 1} de ${fotos.length}`}
              />
            </ScrollView>
          ))}
        </ScrollView>

        <View style={[styles.barra, { top: insets.top + 12 }]}>
          <Text style={styles.contador}>
            {hayVarias ? `${indice + 1} / ${fotos.length}` : ''}
          </Text>
          <Pressable
            onPress={onClose}
            style={styles.boton}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            hitSlop={8}
          >
            <Ionicons name="close" size={24} color="#FDFDFC" />
          </Pressable>
        </View>

        {hayVarias ? (
          <>
            <Pressable
              onPress={() => irA(indice - 1)}
              style={[styles.boton, styles.flecha, { left: 12 }]}
              accessibilityRole="button"
              accessibilityLabel="Foto anterior"
            >
              <Ionicons name="chevron-back" size={24} color="#FDFDFC" />
            </Pressable>
            <Pressable
              onPress={() => irA(indice + 1)}
              style={[styles.boton, styles.flecha, { right: 12 }]}
              accessibilityRole="button"
              accessibilityLabel="Foto siguiente"
            >
              <Ionicons name="chevron-forward" size={24} color="#FDFDFC" />
            </Pressable>
          </>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: '#000000',
  },
  llena: {
    width: '100%',
    height: '100%',
  },
  pagina: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barra: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contador: {
    color: '#FDFDFC',
    fontSize: 15,
  },
  boton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flecha: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
  },
});
