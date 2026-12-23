import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BulkShipmentResult, CarrierAccount, CarrierServiceChoice, CarrierServiceView, CarriersOverview, Shipment, ShipmentInput, ShippingDefaults } from '@shopivo/shared-models';
import { Observable } from 'rxjs';

/** Carrier accounts (secrets write-only) and shipments of orders. */
@Injectable({ providedIn: 'root' })
export class ShippingApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  carriers(t: string): Observable<CarriersOverview> {
    return this.http.get<CarriersOverview>(`${this.base(t)}/carriers`);
  }

  saveCarrier(t: string, carrier: string, input: { credentials: Record<string, string>; sandbox: boolean; version: number }): Observable<CarrierAccount> {
    return this.http.put<CarrierAccount>(`${this.base(t)}/carriers/${encodeURIComponent(carrier)}`, input);
  }

  testCarrier(t: string, carrier: string): Observable<CarrierAccount> {
    return this.http.post<CarrierAccount>(`${this.base(t)}/carriers/${encodeURIComponent(carrier)}/test`, null);
  }

  enableCarrier(t: string, carrier: string, enabled: boolean): Observable<CarrierAccount> {
    return this.http.post<CarrierAccount>(`${this.base(t)}/carriers/${encodeURIComponent(carrier)}/enabled`, { enabled });
  }

  /** Sign in at the carrier (OAuth): returns the carrier's page. */
  connectCarrier(t: string, carrier: string, sandbox: boolean): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(`${this.base(t)}/carriers/${encodeURIComponent(carrier)}/connect`, { sandbox });
  }

  carrierServices(t: string, carrier: string): Observable<CarrierServiceView[]> {
    return this.http.get<CarrierServiceView[]>(`${this.base(t)}/carriers/${encodeURIComponent(carrier)}/services`);
  }

  /** Ticked services become ready shipping methods (unticked ones are switched off). */
  saveCarrierServices(t: string, carrier: string, services: CarrierServiceChoice[]): Observable<CarrierServiceView[]> {
    return this.http.put<CarrierServiceView[]>(`${this.base(t)}/carriers/${encodeURIComponent(carrier)}/services`, { services });
  }

  shipments(t: string, orderId: string): Observable<Shipment[]> {
    return this.http.get<Shipment[]>(`${this.base(t)}/orders/${encodeURIComponent(orderId)}/shipments`);
  }

  createShipment(t: string, orderId: string, input: ShipmentInput): Observable<Shipment> {
    return this.http.post<Shipment>(`${this.base(t)}/orders/${encodeURIComponent(orderId)}/shipments`, input);
  }

  refresh(t: string, shipmentId: string): Observable<Shipment> {
    return this.http.post<Shipment>(`${this.base(t)}/shipments/${encodeURIComponent(shipmentId)}/refresh`, null);
  }

  label(t: string, shipmentId: string): Observable<Blob> {
    return this.http.get(`${this.base(t)}/shipments/${encodeURIComponent(shipmentId)}/label`, { responseType: 'blob' });
  }

  defaults(t: string): Observable<ShippingDefaults> {
    return this.http.get<ShippingDefaults>(`${this.base(t)}/shipping-defaults`);
  }

  saveDefaults(t: string, input: ShippingDefaults): Observable<ShippingDefaults> {
    return this.http.put<ShippingDefaults>(`${this.base(t)}/shipping-defaults`, input);
  }

  /** Shipments for many orders (up to 50); `parcel` sizes this batch, without it the store's default parcel. */
  createShipments(t: string, orderIds: string[], parcel: ShippingDefaults | null): Observable<BulkShipmentResult[]> {
    return this.http.post<BulkShipmentResult[]>(`${this.base(t)}/shipments/bulk`, { orderIds, parcel });
  }

  /** Labels of the orders in one PDF; header X-Labels-Missing lists order numbers without a ready label. */
  labels(t: string, orderIds: string[]): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.base(t)}/shipments/labels`, { orderIds }, { responseType: 'blob', observe: 'response' });
  }
}
