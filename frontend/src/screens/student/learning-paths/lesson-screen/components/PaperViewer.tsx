import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  Linking,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../../theme';
import { spacing, radius, fonts } from '../../../../../theme';
import { paperInlineUrl, paperNativeViewerUrl } from '../utils/paperUrl';

// On native (iOS/Android) we embed the PDF in a WebView. On web we use an
// <iframe> — react-native-webview is not available on the web platform, so
// we render a plain DOM iframe there instead. Both show the PDF inline with
// the same toolbar (refresh + open externally).
export default function PaperViewer({
  paperTitle,
  pdfUrl,
  colors,
}: {
  paperTitle: string;
  pdfUrl: string;
  colors: AppColors;
}) {
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const isWeb = Platform.OS === 'web';
  // Website: the service's inline PDF (raw GitHub only downloads). Phones: Google's viewer of the file.
  const inlineUrl = paperInlineUrl(pdfUrl);
  // react-native-webview has no web build: required only when a phone shows the paper (as PdfViewerModal does).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const NativeWebView: React.ComponentType<any> = isWeb ? View : require('react-native-webview').WebView;

  const openPdf = () => {
    if (isWeb) {
      window.open(inlineUrl, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(pdfUrl).catch(() => {});
    }
  };

  const reload = () => {
    setLoading(true);
    setError(false);
    setReloadKey((k) => k + 1);
  };

  return (
    <View style={styles.container}>
      {/* Toolbar */}
      <View style={[styles.toolbar, { backgroundColor: colors.cardDark, borderBottomColor: colors.borderColor }]}>
        <View style={styles.toolbarLeft}>
          <Feather name="file-text" size={18} color={colors.primary} />
          <Text style={[styles.toolbarTitle, { color: colors.textMain }]} numberOfLines={1}>
            {paperTitle}
          </Text>
        </View>
        <View style={styles.toolbarActions}>
          <TouchableOpacity
            style={[styles.iconButton, { borderColor: colors.borderColor }]}
            onPress={reload}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Refresh PDF"
          >
            <Feather name="refresh-cw" size={18} color={colors.textMain} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.openButton, { backgroundColor: colors.primary }]}
            onPress={openPdf}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Open PDF in browser"
          >
            <Feather name="external-link" size={16} color={colors.onPrimary} />
            <Text style={[styles.openButtonText, { color: colors.onPrimary }]}>Open</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* PDF Preview */}
      <View style={styles.previewWrap}>
        {loading && !error && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={{ color: colors.textMuted, marginTop: 12, fontSize: 13 }}>Loading paper…</Text>
          </View>
        )}
        {error ? (
          <View style={styles.errorOverlay}>
            <Feather name="alert-circle" size={32} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, marginTop: 12, textAlign: 'center', maxWidth: 320 }}>
              Couldn&apos;t load the PDF preview here.
            </Text>
            <TouchableOpacity
              style={[styles.openButton, { backgroundColor: colors.primary, marginTop: 16 }]}
              onPress={openPdf}
              activeOpacity={0.85}
            >
              <Feather name="external-link" size={16} color={colors.onPrimary} />
              <Text style={[styles.openButtonText, { color: colors.onPrimary }]}>Open in browser</Text>
            </TouchableOpacity>
          </View>
        ) : isWeb ? (
          // Web: render a plain DOM iframe so the browser's native PDF viewer shows the file.
          <iframe
            key={`${inlineUrl}#${reloadKey}`}
            src={inlineUrl}
            // A DOM element: plain CSS, not a React Native style.
            style={{ flex: 1, width: '100%', height: '100%', border: 'none', backgroundColor: colors.bgDark }}
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setError(true);
            }}
            title={paperTitle}
          />
        ) : (
          // Native: use react-native-webview (loaded only on phones, like PdfViewerModal).
          <NativeWebView
            key={`${pdfUrl}#${reloadKey}`}
            source={{ uri: paperNativeViewerUrl(pdfUrl) }}
            style={styles.webview}
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setError(true);
            }}
            startInLoadingState={false}
            javaScriptEnabled
            domStorageEnabled
            cacheEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            mixedContentMode="always"
          />
        )}
      </View>
    </View>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.bgDark,
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderBottomWidth: 1,
    },
    toolbarLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
      minWidth: 0,
    },
    toolbarTitle: {
      fontSize: 15,
      fontWeight: '700',
      flex: 1,
      fontFamily: fonts.sans,
    },
    toolbarActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    iconButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    openButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: radius.lg,
    },
    openButtonText: {
      fontSize: 14,
      fontWeight: '700',
    },
    previewWrap: {
      flex: 1,
      position: 'relative',
    },
    webview: {
      flex: 1,
      backgroundColor: c.bgDark,
    },
    loadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.bgDark,
      gap: 8,
    },
    errorOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.bgDark,
      padding: spacing.xl,
      gap: 8,
    },
  });
