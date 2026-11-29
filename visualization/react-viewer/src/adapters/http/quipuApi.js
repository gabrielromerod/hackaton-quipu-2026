// QuipuApi over HTTP: the local Python server (visualization/serve_3d.py) answers /api/*.json.
async function getJson(fetchImpl, url) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

export function createQuipuApi(fetchImpl = (...args) => fetch(...args)) {
  return {
    record: (key) => getJson(fetchImpl, `/api/${key}.json`),
    catalog: () => getJson(fetchImpl, "/api/catalog.json"),
    huanuco: () => getJson(fetchImpl, "/api/huanuco.json"),
  };
}
