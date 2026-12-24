import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type AutomationTrigger = 'ORDER_PLACED' | 'ORDER_PAID';
export type AutomationConditionType =
  'ORDER_TOTAL_AT_LEAST' | 'ORDER_TOTAL_BELOW' | 'CUSTOMER_ORDER_COUNT_AT_LEAST' | 'CUSTOMER_FIRST_ORDER' | 'PAYMENT_METHOD' | 'CONTAINS_PRODUCT';
export type AutomationActionType = 'TAG_CUSTOMER' | 'ORDER_NOTE' | 'NOTIFY_TEAM' | 'MARK_PROCESSING';

/** Only the field its type needs is set; `productName` comes back on read. */
export interface AutomationCondition {
  type: AutomationConditionType; amountMinor?: number | null; count?: number | null; paymentMethod?: string | null;
  productId?: string | null; productName?: string | null;
}
export interface AutomationAction { type: AutomationActionType; tag?: string | null; text?: string | null; }

export interface AutomationRule {
  id: string; name: string; trigger: AutomationTrigger; conditions: AutomationCondition[]; actions: AutomationAction[];
  enabled: boolean; runCount: number; lastRunAt: string | null; version: number;
}
export interface AutomationRuleInput {
  name: string; trigger: AutomationTrigger; conditions: AutomationCondition[]; actions: AutomationAction[]; enabled?: boolean; version?: number;
}
export interface AutomationRun { orderId: string; orderNumber: number; ranAt: string; summary: string; failed: boolean; }

@Injectable({ providedIn: 'root' })
export class AutomationsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/automations`;
  }

  list(t: string): Observable<AutomationRule[]> {
    return this.http.get<AutomationRule[]>(this.base(t));
  }

  runs(t: string, id: string): Observable<AutomationRun[]> {
    return this.http.get<AutomationRun[]>(`${this.base(t)}/${encodeURIComponent(id)}/runs`);
  }

  create(t: string, input: AutomationRuleInput): Observable<AutomationRule> {
    return this.http.post<AutomationRule>(this.base(t), input);
  }

  update(t: string, id: string, input: AutomationRuleInput): Observable<AutomationRule> {
    return this.http.put<AutomationRule>(`${this.base(t)}/${encodeURIComponent(id)}`, input);
  }

  setEnabled(t: string, id: string, enabled: boolean): Observable<AutomationRule> {
    return this.http.put<AutomationRule>(`${this.base(t)}/${encodeURIComponent(id)}/enabled`, { enabled });
  }

  remove(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }
}
