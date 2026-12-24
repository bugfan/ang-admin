export interface ReplaceItem {
  k: string;
  v: string;
}

export interface FormItemProps {
  id?: number;
  name: string;
  base_id?: number;
  mode: "subdomain" | "path";
  target_url: string;
  prefix: string;
  hosts: string;
  replace?: string;
  replaceList?: ReplaceItem[];
  is_protected: number;
  group_ids: number[];
  status: number;
  tunnel_id?: number | string;
  tunnel_token?: string;
  tunnel_type?: string;
  tls_fingerprint?: string;
  remark: string;
}

export interface FormProps {
  formInline: FormItemProps;
}
