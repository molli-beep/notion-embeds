export const NotionDataSource = { fromKey: (key: string) => ({ key, createQuery: (o: object) => ({ key, ...o }) }) }
