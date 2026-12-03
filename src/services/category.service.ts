import { apiClient } from './apiClient';
import type {
  CategoryAttribute,
  CategoryAttributeInput,
  CategoryTreeNode,
  CreateCategoryDTO,
  UpdateCategoryDTO,
} from '../types/category';

const BASE_PATH = 'categories';

export const CategoryService = {
  getTree: async (includeInactive = false): Promise<CategoryTreeNode[]> => {
    const query = includeInactive ? '?include_inactive=true' : '';
    const response = await apiClient.get(`${BASE_PATH}/tree${query}`);
    return response.data.data;
  },

  getAttributes: async (idOrSlug: string): Promise<CategoryAttribute[]> => {
    const response = await apiClient.get(`${BASE_PATH}/${idOrSlug}/attributes`);
    return response.data.attributes || [];
  },

  syncAttributes: async (id: string, attributes: CategoryAttributeInput[]): Promise<CategoryAttribute[]> => {
    const response = await apiClient.put(`${BASE_PATH}/${id}/attributes`, { attributes });
    return response.data.attributes || [];
  },

  create: async (data: CreateCategoryDTO): Promise<CategoryTreeNode> => {
    const response = await apiClient.post(BASE_PATH, data);
    return response.data.data;
  },

  update: async (id: string, data: UpdateCategoryDTO): Promise<CategoryTreeNode> => {
    const response = await apiClient.patch(`${BASE_PATH}/${id}`, data);
    return response.data.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE_PATH}/${id}`);
  },

  flattenTree: (nodes: CategoryTreeNode[], prefix = ''): Array<{ id: string; label: string; node: CategoryTreeNode }> => {
    return nodes.flatMap((node) => {
      const currentLabel = prefix ? `${prefix} › ${node.name}` : node.name;
      return [
        { id: node.id, label: currentLabel, node },
        ...CategoryService.flattenTree(node.children || [], currentLabel),
      ];
    });
  },

  findPathIds: (nodes: CategoryTreeNode[], targetId: string): string[] => {
    for (const node of nodes) {
      if (node.id === targetId) return [node.id];
      if (node.children?.length) {
        const subPath = CategoryService.findPathIds(node.children, targetId);
        if (subPath.length > 0) return [node.id, ...subPath];
      }
    }
    return [];
  }
};