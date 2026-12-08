export const NotionDataSource = {
	fromKey: () => ({
		createQuery: (o: { filter: { select: { equals: string } } }) => ({ status: o.filter.select.equals }),
		subscribe: () => () => {},
		page: (id: string) => ({ target: { type: "data_source_descendant", pageId: id } }),
	}),
}
