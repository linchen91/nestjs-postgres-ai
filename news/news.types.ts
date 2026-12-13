export interface TrafficMessage {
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

export interface TrafficResponse {
  summary: string;
  timestamp: string;
  total: number;
  messages: TrafficMessage[];
}
