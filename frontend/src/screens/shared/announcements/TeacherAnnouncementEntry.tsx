import React from 'react';
import { Platform } from 'react-native';
import AnnouncementManagerScreen from './AnnouncementManagerScreen';
import TeacherAnnouncementsWorkspace from './TeacherAnnouncementsWorkspace';

export default function TeacherAnnouncementEntry(props: any) {
  return Platform.OS === 'web' ? <TeacherAnnouncementsWorkspace {...props} legacyComposer /> : <AnnouncementManagerScreen {...props} />;
}
