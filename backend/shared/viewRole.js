// Staff can be parents too. The parent portal sends ?as=parent, and the request is then answered
// like a parent's: only the children saved in parent_children for this email. It never gives more
// than that, so it is safe to take from the request.
const STAFF = ['teacher', 'school_admin', 'super_admin'];
const viewRole = (user, query) => (query?.as === 'parent' && STAFF.includes(user?.role) ? 'parent' : user?.role);

module.exports = { viewRole };
