// Friendly aliases over the generated OpenAPI types. Import with `import type` only:
// this package has no runtime code, so it never needs to be built or bundled.
import type { components, paths } from './openapi.js';

type Schemas = components['schemas'];

export type { components, paths };

export type Problem = Schemas['Problem'];
export type ErrorCode = Schemas['ErrorCode'];
export type LoginRequest = Schemas['LoginRequest'];
export type Player = Schemas['Player'];
export type Game = Schemas['Game'];
export type OfferCategory = Schemas['OfferCategory'];
export type Money = Schemas['Money'];
export type StockLevels = Schemas['StockLevels'];
export type Offer = Schemas['Offer'];
export type OfferWithServerTime = Schemas['OfferWithServerTime'];
export type OfferPage = Schemas['OfferPage'];
export type ReservationStatus = Schemas['ReservationStatus'];
export type CreateReservationRequest = Schemas['CreateReservationRequest'];
export type Reservation = Schemas['Reservation'];
export type OrderStatus = Schemas['OrderStatus'];
export type CreateOrderRequest = Schemas['CreateOrderRequest'];
export type Order = Schemas['Order'];
export type Checkout = Schemas['Checkout'];
export type Purchase = Schemas['Purchase'];
export type PurchasePage = Schemas['PurchasePage'];
export type PaymentWebhook = Schemas['PaymentWebhook'];
export type WebhookAck = Schemas['WebhookAck'];
