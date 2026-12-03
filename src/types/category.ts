export type AttributeDataType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'SELECT';

export interface CategoryAttribute {
  id?: string;
  category_id?: string;
  name: string;
  key: string;
  data_type: AttributeDataType;
  unit?: string | null;
  options: string[];
  is_filterable: boolean;
  is_required: boolean;
  display_order: number;
  inherited_from?: {
    id: string;
    name: string;
  } | null;
}

export interface CategoryAttributeInput {
  name: string;
  key?: string;
  data_type: AttributeDataType;
  unit?: string | null;
  options?: string[];
  is_filterable?: boolean;
  is_required?: boolean;
  display_order?: number;
}

export interface CategoryTreeNode {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  path: string;
  depth: number;
  is_active: boolean;
  products_count: number;
  attributes?: CategoryAttribute[];
  is_leaf: boolean;
  children: CategoryTreeNode[];
}

export interface CreateCategoryDTO {
  name: string;
  parent_id?: string | null;
  is_active?: boolean;
  attributes?: CategoryAttributeInput[];
}

export interface UpdateCategoryDTO {
  name?: string;
  parent_id?: string | null;
  is_active?: boolean;
  attributes?: CategoryAttributeInput[];
}