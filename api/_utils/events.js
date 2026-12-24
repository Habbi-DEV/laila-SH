import supabase from './db-client.js';

// Journal de l'administration. Ne lève jamais d'erreur : l'action elle-même est déjà faite.
export async function logEvent(admin, action, { order_id = null, target = '', detail = {} } = {}) {
  try {
    const { error } = await supabase.from('admin_events').insert({ actor: admin?.email || '', action, order_id, target: String(target).slice(0, 200), detail });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('admin_events', err);
    return false;
  }
}

export async function fetchAll(build, PAGE = 1000) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
