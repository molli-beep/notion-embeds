export const NotionDataSource = {
	fromKey: (key: string) => ({
		createQuery: () => ({ key }),
		page: (id: string) => ({ target: { pageId: id } }),
	}),
}
