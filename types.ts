export interface Attachment {
  type: 'image' | 'video' | 'file';
  mimeType: string;
  data: string; // Base64 string
  url?: string; // For preview
}

export interface GroundingChunk {
  web?: { uri: string; title: string };
}

export interface GroundingMetadata {
  groundingChunks: GroundingChunk[];
  webSearchQueries?: string[];
  searchEntryPoint?: { renderedContent: string };
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  isError?: boolean;
  isThinking?: boolean; // Was this generated with thinking mode?
  attachments?: Attachment[];
  groundingMetadata?: GroundingMetadata;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  timestamp: number;
}

export enum ChatStatus {
  IDLE = 'IDLE',
  LOADING = 'LOADING', // Initial connection
  THINKING = 'THINKING', // Specifically for the "Thinking" phase
  STREAMING = 'STREAMING', // Receiving text
  ERROR = 'ERROR'
}

export interface Personality {
  id: string;
  name: string;
  description: string;
  instruction: string;
  icon?: string;
}