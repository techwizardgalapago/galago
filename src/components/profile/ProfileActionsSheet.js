import { Modal, View, Text, Pressable, StyleSheet, Linking } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { useMedia } from '../../hooks/useMedia';

const WHATSAPP_NUMBER = 'PLACEHOLDER'; // reemplazar con el número real (sin +)
const INSTAGRAM_HANDLE = 'PLACEHOLDER'; // reemplazar con el handle real

export default function ProfileActionsSheet({ visible, onClose }) {
  const { doLogout } = useAuth();
  const { isMobile, isTablet, isDesktop, isWide } = useMedia();

  let maxWidth;
  if (isTablet) maxWidth = 520;
  if (isDesktop) maxWidth = 640;
  if (isWide) maxWidth = 720;

  const handleWhatsApp = () => {
    Linking.openURL(`whatsapp://send?phone=${WHATSAPP_NUMBER}`).catch(() =>
      Linking.openURL(`https://wa.me/${WHATSAPP_NUMBER}`)
    );
  };

  const handleInstagram = () => {
    Linking.openURL(`instagram://user?username=${INSTAGRAM_HANDLE}`).catch(() =>
      Linking.openURL(`https://instagram.com/${INSTAGRAM_HANDLE}`)
    );
  };

  const handleLogout = async () => {
    onClose();
    try {
      await doLogout();
      router.replace('/(auth)/login');
    } catch (e) {
      console.error('Logout failed:', e);
    }
  };

  const handleSettings = () => {
    onClose();
    router.push('/(tabs)/perfil/settings/register');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[
          styles.sheet,
          !isMobile && maxWidth ? { maxWidth, alignSelf: 'center', width: '100%' } : null,
        ]}>
        <Pressable style={styles.closeButton} onPress={onClose} hitSlop={8}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>

        <View style={styles.buttons}>
          <Pressable style={[styles.btn, styles.btnAjustes]} onPress={handleSettings}>
            <Text style={styles.btnText}>Ajustes de perfil</Text>
          </Pressable>

          <Pressable style={[styles.btn, styles.btnWhatsApp]} onPress={handleWhatsApp}>
            <Ionicons name="logo-whatsapp" size={22} color="#fdfdfc" />
            <Text style={styles.btnText}>Contáctanos</Text>
          </Pressable>

          <Pressable style={[styles.btn, styles.btnInstagram]} onPress={handleInstagram}>
            <Ionicons name="logo-instagram" size={22} color="#fdfdfc" />
            <Text style={styles.btnText}>Instagram</Text>
          </Pressable>

          <Pressable style={[styles.btn, styles.btnCerrar]} onPress={handleLogout}>
            <Text style={styles.btnText}>Cerrar sesión</Text>
          </Pressable>
        </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#fdfdfc',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 22,
    paddingBottom: 34,
    paddingHorizontal: 22,
  },
  closeButton: {
    alignSelf: 'flex-end',
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  closeText: {
    fontSize: 16,
    color: '#1B2222',
  },
  buttons: {
    gap: 16,
  },
  btn: {
    height: 50,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnAjustes: { backgroundColor: '#979797' },
  btnWhatsApp: { backgroundColor: '#259d4e' },
  btnInstagram: { backgroundColor: '#e1306c' },
  btnCerrar: { backgroundColor: '#fd1d1d' },
  btnText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#fdfdfc',
    letterSpacing: -0.32,
  },
});
