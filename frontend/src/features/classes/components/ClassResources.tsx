import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useResourcesState } from '../../../screens/shared/resources/hooks/useResourcesState';
import PdfViewerModal from '../../../screens/shared/resources/components/PdfViewerModal';
import { addFile } from '../../../screens/shared/resources/services/resourcesApi';

export default function ClassResources({ grade, section, curricula, onManage }: {
  grade: string; section: string; curricula: string[]; onManage: () => void;
}) {
  const { colors } = useTheme();
  const classScope = `class:${JSON.stringify([grade, section])}`;
  const state = useResourcesState(classScope);
  const { load, folderId, data } = state;
  const [addingLink, setAddingLink] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  useEffect(() => { void load(folderId); }, [folderId, load]);

  const scopes = new Set(['school', grade, classScope, ...curricula]);
  const match = (name: string, scope: string) => scopes.has(scope) && name.toLowerCase().includes(state.search.trim().toLowerCase());
  const folders = data?.folders.filter((folder) => match(folder.name, folder.scope)) || [];
  const files = data?.files.filter((file) => match(file.title, file.scope)) || [];
  const canManage = !!data?.canManage && (!folderId || data.folderScope === classScope);
  const control = { borderColor: colors.borderColor, borderWidth: 1, borderRadius: 9, padding: 9, backgroundColor: colors.cardDark };
  const label = { color: colors.textMain, fontSize: 13 };

  function button(name: string, press: () => void, disabled = false) {
    return <TouchableOpacity key={name} style={control} accessibilityRole="button" disabled={disabled} onPress={press}><Text style={label}>{name}</Text></TouchableOpacity>;
  }

  async function saveLink() {
    if (!title.trim() || !/^https:\/\/[^\s]+$/i.test(url.trim())) {
      setLinkError('Enter a title and an HTTPS link.');
      return;
    }
    setSavingLink(true);
    setLinkError('');
    try {
      await addFile({ title: title.trim(), folderId, fileUrl: url.trim(), scope: classScope });
      setAddingLink(false);
      setTitle('');
      setUrl('');
      await load(folderId);
    } catch (err: any) {
      setLinkError(err.message || 'Could not add the resource.');
    } finally {
      setSavingLink(false);
    }
  }

  return <>
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, width: '100%', maxWidth: 1100, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.textHeading, fontWeight: '800', fontSize: 20 }}>Class resources</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {button('Library', () => state.goCrumb(null))}
        {data?.breadcrumb.map((folder) => button(folder.name, () => state.goCrumb(folder.id)))}
      </View>
      <TextInput style={[control, label]} placeholder="Search folders and files" placeholderTextColor={colors.textDim} value={state.search} onChangeText={state.setSearch} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {canManage && <>
          {button('New folder', () => state.setShowNewFolder(!state.showNewFolder), state.busy)}
          {button('Add resource link', () => setAddingLink(!addingLink), savingLink)}
          {Platform.OS === 'web' && button('Upload file', state.uploadFile, state.busy)}
        </>}
        {button('Open resource library', onManage)}
      </View>
      {canManage && state.showNewFolder && <View style={{ gap: 7 }}>
        <TextInput style={[control, label]} maxLength={100} value={state.newFolderName} onChangeText={state.setNewFolderName} placeholder="Folder name" placeholderTextColor={colors.textDim} />
        {button('Create folder', state.submitNewFolder, state.busy || !state.newFolderName.trim())}
      </View>}
      {canManage && addingLink && <View style={{ gap: 7 }}>
        <TextInput style={[control, label]} value={title} onChangeText={setTitle} placeholder="Resource title" placeholderTextColor={colors.textDim} />
        <TextInput style={[control, label]} value={url} onChangeText={setUrl} placeholder="https://…" placeholderTextColor={colors.textDim} autoCapitalize="none" keyboardType="url" />
        {button('Save resource link', saveLink, savingLink)}
      </View>}
      {!!(state.error || linkError) && <Text style={{ color: colors.accentRed }}>{state.error || linkError}</Text>}
      {state.error && button('Reload resources', () => load(folderId))}
      {state.loading ? <Text style={label}>Loading resources…</Text> : <>
        {data && !folders.length && !files.length && <Text style={label}>{state.search ? 'No resources match your search.' : 'No resources in this folder.'}</Text>}
        {folders.map((folder) => (
          <TouchableOpacity key={folder.id} style={[control, { flexDirection: 'row', gap: 9, alignItems: 'center' }]} onPress={() => state.openFolder(folder.id)} accessibilityRole="button">
            <Feather name="folder" size={16} color={colors.accentYellow} /><Text style={label}>{folder.name}</Text>
          </TouchableOpacity>
        ))}
        {files.map((file) => (
          <TouchableOpacity key={file.id} style={[control, { flexDirection: 'row', gap: 9, alignItems: 'center' }]} onPress={() => state.openFile(file)} accessibilityRole="button">
            <Feather name="file-text" size={16} color={colors.accentBlue} /><Text style={label}>{file.title}</Text>
          </TouchableOpacity>
        ))}
      </>}
    </ScrollView>
    {state.viewerDoc && <PdfViewerModal visible doc={state.viewerDoc} onClose={() => state.setViewerDoc(null)} />}
  </>;
}
