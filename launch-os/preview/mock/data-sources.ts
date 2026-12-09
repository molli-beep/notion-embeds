export const NotionDataSource = {
	fromKey: (key: string) => ({
		key,
		createQuery: (o: Record<string, unknown>) => ({ key, ...o }),
		page: (id: string) => ({ target: { type: "data_source_descendant", pageId: id }, source: key }),
	}),
}
