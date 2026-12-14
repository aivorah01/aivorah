/**
 * The old AI Teacher page (/AITeacher). AI Teacher now answers inside each
 * topic's Ask Aivorah tab (My Learning Paths → subject → chapter → topic), so
 * this route only sends old links and bookmarks to My Learning Paths.
 */
import { useEffect } from 'react';
import { useIsFocused } from '@react-navigation/native';

export default function AITeacherRedirect({ navigation }: { navigation: any }) {
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) navigation?.navigate?.('LearningPaths');
  }, [focused, navigation]);
  return null;
}
