import type {
  GridTypeDto,
  LayerKindDto,
  MapObjectStyleDto,
  ObjectLayerKindDto,
  PointDto,
  ShapeDto,
} from '@epiquest/shared';

export type GridType = GridTypeDto;
export type LayerKind = LayerKindDto;
export type ObjectLayerKind = ObjectLayerKindDto;
export type Point = PointDto;
export type Shape = ShapeDto;
export type MapObjectStyle = MapObjectStyleDto;

export type GameMap = {
  id: string;
  campaignId: string;
  name: string;
  gridType: GridType;
  widthCells: number;
  heightCells: number;
  cellPx: number;
  cellFt: number;
  fogEnabled: boolean;
  active: boolean;
  backgroundAssetId: string | null;
  backgroundOffset: Point;
  createdAt: Date;
  updatedAt: Date;
};

export type MapLayer = {
  id: string;
  mapId: string;
  kind: LayerKind;
  sortOrder: number;
};

export type MapObject = {
  id: string;
  mapId: string;
  layerId: string;
  layer: ObjectLayerKind;
  assetId: string | null;
  shape: Shape;
  style: MapObjectStyle | null;
  zIndex: number;
  label: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MapDetail = {
  map: GameMap;
  layers: MapLayer[];
  objects: MapObject[];
};

export type CreateMapInput = {
  name: string;
  gridType: GridType;
  widthCells: number;
  heightCells: number;
  cellPx: number;
  cellFt: number;
};

export type MapChanges = {
  name?: string;
  widthCells?: number;
  heightCells?: number;
  cellPx?: number;
  cellFt?: number;
  backgroundAssetId?: string | null;
  backgroundOffset?: Point;
};

export type CreateMapObjectInput = {
  layer: ObjectLayerKind;
  assetId?: string | null;
  shape: Shape;
  style?: MapObjectStyle | null;
  zIndex?: number;
  label?: string | null;
};

export type MapObjectChanges = {
  layer?: ObjectLayerKind;
  assetId?: string | null;
  shape?: Shape;
  style?: MapObjectStyle | null;
  zIndex?: number;
  label?: string | null;
};

export type StoredMapObjectChanges = {
  layerId?: string;
  assetId?: string | null;
  shape?: Shape;
  style?: MapObjectStyle | null;
  zIndex?: number;
  label?: string | null;
};
