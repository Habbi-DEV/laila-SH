// Faux ZR Express en mémoire, d'après https://docs.zrexpress.app : uniquement ce que /api utilise.
export function fakeZr() {
  const t = (id, level, name, parentId, code) => ({ id, level, name, parentId, code, delivery: { hasHomeDelivery: true, hasPickupPoint: true } });
  const hub = (id, name, w, c, isPickupPoint = true) => ({ id, name, isPickupPoint, address: { cityTerritoryId: w, districtTerritoryId: c, district: name, street: 'Rue 1' } });
  const zr = {
    memberships: [{ tenantId: 'tenant-1', isActive: true, isDefault: true }, { tenantId: 'tenant-2', isActive: true, isDefault: false }],
    parcels: [], fail: null, afterCreate: null,
    territories: [t('w16', 'wilaya', 'Alger', null, 16), t('w31', 'wilaya', 'Oran', null, 31), t('c-bez', 'commune', 'Bab ezzouar', 'w16', 1621), t('c-kou', 'commune', 'Kouba', 'w16', 1618),
      t('c-fay', 'commune', 'Ould Fayet', 'w16', 1640), t('c-reg', 'commune', 'Réghaïa', 'w16', 1643), t('c-oran', 'commune', 'Oran', 'w31', 3101)],
    hubs: [hub('hub-bez', 'Bab Ezzouar', 'w16', 'c-bez'), hub('hub-reg', 'Reghaia', 'w16', 'c-reg'), hub('hub-kou', 'Kouba', 'w16', 'c-kou'),
      hub('hub-tri', 'Centre de tri', 'w16', 'c-kou', false), hub('hub-oran', 'Oran', 'w31', 'c-oran')],
  };
  const page = (items, { pageNumber = 1, pageSize = 10 }) => Response.json({
    items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), totalPages: Math.ceil(items.length / pageSize),
  });
  const invalid = description => Response.json({ title: 'General.Validation', status: 400, errors: [{ code: 'Validation', description }] }, { status: 400 });

  zr.fetch = async (url, { method, headers, body }) => {
    const path = String(url).replace('https://api.zrexpress.app/api/v1', '');
    const b = body ? JSON.parse(body) : {};
    const failed = zr.fail?.(method, path);
    if (failed) return failed;
    if (headers['X-Api-Key'] !== 'k') return new Response('', { status: 401 });
    if (path === '/users/profile') return Response.json({ memberships: zr.memberships });
    if (headers['X-Tenant'] !== 'tenant-1') return new Response('', { status: 403 });
    if (path === '/territories/search') return page(zr.territories, b);
    if (path === '/hubs/search') return page(zr.hubs, b);
    if (path === '/workflows/search') return page([{ id: 'f', isDefault: true, states: [{ id: 'state-new', name: 'commande_recue' }, { id: 'state-ready', name: 'pret_a_expedier' }] }], b);
    if (path === '/parcels/search') {
      if (b.advancedFilter || b.advancedSearch?.fields.join() !== 'customer.phone.number1') return invalid('Recherche non documentée');
      return page(zr.parcels.filter(p => p.customer.phone.number1.includes(b.advancedSearch.keyword)), b);
    }
    if (path === '/delivery-pricing/rates') {
      const prices = (home, desk) => [{ deliveryType: 'home', price: home }, { deliveryType: 'pickup-point', price: desk }, { deliveryType: 'return', price: 200 }];
      return Response.json({ rates: [{ toTerritoryId: 'c-bez', deliveryPrices: prices(600, 400) }, { toTerritoryId: 'c-reg', deliveryPrices: prices(650, 400) }, ...(zr.rates || [])] });
    }
    if (path === '/parcels/labels/individual') return Response.json({ parcelLabelFiles: b.trackingNumbers.map(n => ({ trackingNumber: n, fileUrl: `https://labels.example/${n}.html` })), failedTrackingNumbers: [] });
    if (path === '/parcels' && method === 'POST') {
      if (!/^[0-9a-f-]{36}$/.test(b.customer?.customerId)) return invalid('CustomerId');
      if (!/^\+213[567]\d{8}$/.test(b.customer.phone?.number1)) return invalid('Phone');
      if (!b.orderedProducts?.length || !b.description || b.amount > 150000) return invalid('Parcel');
      if (b.deliveryType === 'pickup-point' && !b.hubId) return invalid('HubId is required');
      if (zr.parcels.some(p => p.externalId === b.externalId)) return invalid('ExternalId must be unique');
      const parcel = { ...b, id: `p${zr.parcels.length + 1}`, trackingNumber: `16-TEST${zr.parcels.length + 1}-ZR` };
      zr.parcels.push(parcel);
      zr.afterCreate?.();
      return Response.json({ id: parcel.id }, { status: 201 });
    }
    const found = zr.parcels.find(p => path === `/parcels/${p.id}`);
    return found ? Response.json(found) : Response.json({ title: 'Parcels.NotFound', detail: 'not found' }, { status: 404 });
  };
  return zr;
}
