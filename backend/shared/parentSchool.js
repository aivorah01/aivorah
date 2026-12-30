// A parent who signed up alone has no school saved. Their school is then the school of a linked child.
async function schoolOfChildren(supabase, parentEmail) {
  if (!parentEmail) return null;
  const { data: links } = await supabase.from('parent_children').select('child_id').eq('parent_email', String(parentEmail).toLowerCase().trim());
  const ids = (links || []).map((l) => l.child_id);
  if (!ids.length) return null;
  const { data: kids } = await supabase.from('users').select('school_id').in('id', ids);
  return (kids || []).map((k) => k.school_id).find(Boolean) || null;
}

async function withParentSchool(supabase, user) {
  if (!user || user.role !== 'parent' || user.school_id) return user;
  const schoolId = await schoolOfChildren(supabase, user.email).catch(() => null);
  return schoolId ? { ...user, school_id: schoolId } : user;
}

module.exports = { schoolOfChildren, withParentSchool };
