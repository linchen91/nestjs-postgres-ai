export interface User {
  Id: number;
  Account: string;
  Name?: string | null;
  Email?: string | null;
  IsActive?: boolean;
  RoleId?: number | null;
  CreatedDate?: string;
  UpdatedDate?: string;
}

export interface Device {
  Id: number;
  Code?: string | null;
  Name?: string | null;
  DeviceType?: string | null;
  Params?: string | null;
  Lat?: number | null;
  Lng?: number | null;
  IsActive?: boolean;
  Status?: string | null;
  CreatedDate?: string;
  UpdatedDate?: string;
}

export interface Role {
  Id: number;
  Name?: string | null;
  Devices?: Device[];
  CreatedDate?: string;
  UpdatedDate?: string;
}

export interface DeviceEvent {
  deviceid: string;
  devicename?: string;
  status?: string;
  type?: string;
  eventtime?: string;
}

export interface DeviceStats {
  deviceCounts: number;
  activeCount: number;
  errorCount: number;
  offlineCount: number;
  RecUpdDevices: Array<{ Name: string; Status: string; UpdatedDate: string }>;
}

export interface NewsMessage {
  id: string;
  category: string;
  category_id: string;
  headline: string;
  description: string;
  time: string;
  visualization: string;
  lat: number;
  lon: number;
  both_directions: boolean;
}

export interface NewsResponse {
  summary: string;
  timestamp: string;
  total: number;
  messages: NewsMessage[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  isHtml: boolean;
}
