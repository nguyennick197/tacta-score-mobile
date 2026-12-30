import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { LevelGuide } from '@/components/LevelGuide';
import { Status } from '@/components/Status';
import { errorMessage } from '@/lib/errorMessage';
import { theme } from '@/lib/theme';

export default function Camera() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Status text="Allow camera access to photograph the board. You can also go back and choose an existing photo.">
        {permission.canAskAgain ? (
          <Button title="Continue" primary onPress={requestPermission} />
        ) : (
          <Button title="Open Settings" primary onPress={() => Linking.openSettings()} />
        )}
      </Status>
    );
  }

  const shoot = async () => {
    setTaking(true);
    try {
      const picture = await camera.current?.takePictureAsync({ quality: 1 });
      if (picture) router.replace({ pathname: '/scan', params: { uri: picture.uri } });
    } catch (e) {
      Alert.alert('Could not take the photo', errorMessage(e));
    } finally {
      setTaking(false);
    }
  };
  const disabled = !ready || taking;
  return (
    <View style={styles.screen}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        onCameraReady={() => setReady(true)}
        onMountError={(e) => Alert.alert('The camera is not available', e.message)}
      />
      <SafeAreaView edges={['bottom']} style={styles.controls}>
        <LevelGuide />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={shoot}
          style={({ pressed }) => [styles.shutter, (pressed || disabled) && { opacity: 0.5 }]}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  controls: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 32, paddingBottom: 24 },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 6,
    borderColor: '#FFFFFF99',
    backgroundColor: theme.text,
  },
});
