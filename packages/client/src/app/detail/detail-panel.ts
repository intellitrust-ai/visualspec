import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, output } from '@angular/core';
import type { DetailRelation, ElementDetail } from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { RichHtml } from '../content/rich-html';
import { Format, heading } from '../format/format';
import { TONE_COLOR } from '../graph/notation';
import { I18n, warningText } from '../i18n';
import { Live, onNotice } from '../live/live';

/** An element to go to from the panel: the identifier and the view of its document. */
export interface DetailTarget {
  id: string;
  view?: string;
}

/**
 * The detail panel of the selected element (Requirement 10): text, attributes, hierarchy, outgoing and incoming
 * relations with their type, citations included (Requirement 11), unresolved references and warnings. Every named
 * element leads to that element.
 */
@Component({
  selector: 'app-detail-panel',
  imports: [HlmAlert, HlmButton, HlmSpinner, RichHtml],
  host: { role: 'complementary', '[attr.aria-label]': 't().detail.label' },
  template: `
    <div class="head">
      <span class="text-muted-foreground text-xs">
        @if (detail(); as d) {
          {{ typeName(d.type) }}
        }
      </span>
      <button
        hlmBtn
        variant="ghost"
        size="icon-sm"
        [attr.aria-label]="t().detail.close"
        [title]="t().detail.close"
        (click)="closed.emit()"
      >
        ✕
      </button>
    </div>
    @if (detail(); as d) {
      <h2>
        <span class="id">{{ shown(d) }}</span>
        {{ d.title || (d.summary === d.header ? '' : d.summary) }}
      </h2>
      <div class="tags">
        @if (status(d); as s) {
          <span class="chip" [style.background]="s.color">{{ s.label }}</span>
        }
        @for (v of values(d); track v) {
          <span class="chip muted">{{ v }}</span>
        }
        @if (d.progress; as p) {
          <span class="text-muted-foreground text-xs">{{
            t().notation.progress(p.done, p.total)
          }}</span>
        }
        @if (d.date) {
          <span class="text-muted-foreground text-xs">{{ t().detail.date }}: {{ d.date }}</span>
        }
      </div>
      <div class="actions">
        <button hlmBtn variant="outline" size="sm" (click)="openDocument.emit(d)">
          {{ t().detail.openDocument }}
        </button>
        @if (d.view !== currentView()) {
          <button hlmBtn variant="outline" size="sm" (click)="openView.emit(d)">
            {{ t().detail.openView }}
          </button>
        }
      </div>

      @if (d.parent || d.children?.length || d.parts?.length) {
        <dl class="links">
          @if (d.parent; as p) {
            <dt>{{ typeName(d.related?.[p]?.type) }}</dt>
            <dd>
              <button class="ref" (click)="go.emit({ id: p })">{{ header(d, p) }}</button>
            </dd>
          }
          @if (d.children?.length) {
            <dt>{{ typeName(d.related?.[d.children![0]!]?.type, true) }}</dt>
            <dd>
              @for (c of d.children; track c) {
                <button class="ref" (click)="go.emit({ id: c })">{{ header(d, c) }}</button>
              }
            </dd>
          }
          @if (d.parts?.length) {
            <dt>{{ typeName(d.related?.[d.parts![0]!]?.type, true) }}</dt>
            <dd>
              @for (c of d.parts; track c) {
                <button class="ref" (click)="go.emit({ id: c })">{{ header(d, c) }}</button>
              }
            </dd>
          }
        </dl>
      }

      @if (d.attributes.length) {
        <h3>{{ t().detail.attributes }}</h3>
        <dl class="attributes">
          @for (a of d.attributes; track $index) {
            <dt>{{ a.name }}</dt>
            <dd
              [appRichHtml]="a.html"
              (ref)="go.emit({ id: $event })"
              (file)="file.emit($event)"
            ></dd>
          }
        </dl>
      }

      @if (d.html) {
        <div
          class="vs-document compact"
          [appRichHtml]="d.html"
          (ref)="go.emit({ id: $event })"
          (file)="file.emit($event)"
        ></div>
      }

      @for (p of d.proposed ?? []; track $index) {
        <h3 data-testid="proposed">
          {{ t().detail.proposed }}
          <button
            class="ref"
            [title]="p.path + ':' + p.line"
            (click)="go.emit({ id: p.change.id, view: p.change.view })"
          >
            {{ p.change.header }}
          </button>
        </h3>
        <div
          class="vs-document compact proposed"
          [appRichHtml]="p.html"
          (ref)="go.emit({ id: $event })"
          (file)="file.emit($event)"
        ></div>
      }

      @for (group of groups(); track group.key) {
        <h3>{{ group.title }}</h3>
        @if (group.relations.length) {
          <ul class="relations" [attr.data-testid]="'relations-' + group.key">
            @for (r of group.relations; track $index) {
              <li>
                <span class="type" [attr.data-type]="r.type">{{ typeLabel(r) }}</span>
                <button
                  class="ref"
                  [title]="sources(r)"
                  (click)="go.emit({ id: r.element.id, view: r.element.view })"
                >
                  {{ r.element.header }}
                </button>
                <span class="title">{{ r.element.title }}</span>
                @if (r.subtree) {
                  <span class="text-muted-foreground text-xs">{{
                    t().detail.subtree(r.subtree)
                  }}</span>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="text-muted-foreground text-sm">{{ t().detail.none }}</p>
        }
      }

      @if (d.unresolved.length) {
        <h3>{{ t().detail.unresolved }}</h3>
        <ul class="relations">
          @for (u of d.unresolved; track $index) {
            <li>
              <span class="type">{{ u.attribute ?? t().detail.citation }}</span>
              <span class="unresolved">{{ u.target }}</span>
              <span class="text-muted-foreground text-xs">{{ u.path }}:{{ u.line }}</span>
            </li>
          }
        </ul>
      }

      @if (d.warnings.length) {
        <h3>{{ t().detail.warnings }}</h3>
        <ul class="warnings">
          @for (w of d.warnings; track $index) {
            <li>⚠ {{ warning(w) }}</li>
          }
        </ul>
      }
    } @else if (resource.error()) {
      <div hlmAlert variant="destructive">{{ t().detail.notFound }}</div>
    } @else {
      <hlm-spinner class="mx-auto my-8 block size-8" [aria-label]="t().loading" />
    }
  `,
  styles: `
    :host {
      display: block;
      overflow: auto;
      padding: 0.5rem 0.9rem 1.5rem;
      font-size: 0.875rem;
      background: var(--background);
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    h2 {
      font-size: 1.05rem;
      font-weight: 600;
      margin: 0 0 0.4rem;
    }
    .id {
      margin-right: 0.3rem;
    }
    h3 {
      font-size: 0.8rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--muted-foreground);
      margin: 1rem 0 0.35rem;
    }
    .tags,
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem;
      margin-bottom: 0.5rem;
    }
    .chip {
      border-radius: 999px;
      padding: 0 0.5rem;
      font-size: 0.72rem;
      color: #fff;
    }
    .chip.muted {
      background: var(--muted);
      color: var(--foreground);
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.2rem 0.6rem;
      margin: 0.5rem 0;
    }
    dt {
      color: var(--muted-foreground);
    }
    dd {
      margin: 0;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .proposed {
      border-left: 3px solid var(--border);
      padding-left: 0.6rem;
    }
    .ref {
      color: var(--vs-link);
      font-weight: 600;
      margin-right: 0.35rem;
      cursor: pointer;
    }
    .ref:hover {
      text-decoration: underline;
    }
    .relations {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .relations li {
      padding: 0.15rem 0;
      overflow-wrap: anywhere;
    }
    .type {
      display: inline-block;
      min-width: 6.5rem;
      color: var(--muted-foreground);
      font-size: 0.78rem;
    }
    .unresolved {
      color: var(--vs-unresolved);
      margin-right: 0.35rem;
    }
    .warnings {
      padding-left: 0;
      list-style: none;
      color: var(--vs-warning);
    }
  `,
})
export class DetailPanel {
  /** The element to show. */
  readonly element = input.required<string>();
  /** The open graph view: if the element belongs to another document, the panel offers to open its view. */
  readonly currentView = input<string | undefined>();

  /** An element named in the panel: relation, hierarchy or reference in the text. */
  readonly go = output<DetailTarget>();
  /** The graph view of the element's document, even if the element is a node of the open view. */
  readonly openView = output<ElementDetail>();
  readonly openDocument = output<ElementDetail>();
  /** A link to another project file. */
  readonly file = output<string>();
  readonly closed = output<void>();

  protected readonly t = inject(I18n).t;
  private readonly format = inject(Format).notation;
  private readonly description = inject(Format).description;
  protected readonly resource = httpResource<ElementDetail>(() => ({
    url: '/api/element',
    params: { id: this.element() },
  }));
  protected readonly detail = computed(() =>
    this.resource.hasValue() && this.resource.value().id === this.element()
      ? this.resource.value()
      : undefined,
  );

  constructor() {
    // The documents changed on disk: the detail is reread (ADR-008 D4).
    onNotice(inject(Live).documents, () => this.resource.reload());
  }
  protected readonly groups = computed(() => {
    const d = this.detail();
    if (!d) return [];
    return [
      { key: 'outgoing', title: this.t().detail.outgoing, relations: d.outgoing },
      { key: 'incoming', title: this.t().detail.incoming, relations: d.incoming },
    ];
  });

  /** The name of a relation: citation, or the name the format gives the type, or the written one. */
  protected typeLabel(r: DetailRelation): string {
    return r.kind === 'typed'
      ? this.format().relation(r.type, r.label).label
      : r.kind === 'citation'
        ? this.t().detail.citation
        : r.type;
  }

  protected sources(r: DetailRelation): string {
    return r.sources
      .map((s) => `${s.path}:${s.line}${s.attribute ? ` (${s.attribute})` : ''}`)
      .join('\n');
  }

  /** The name of a format type, as a title; plural for the contained elements. */
  protected typeName(type: string | undefined, plural = false): string {
    const t = type === undefined ? undefined : this.format().type(type);
    return t ? heading(plural ? t.plural : t.label) : (type ?? '');
  }

  /**
   * The element of the detail: the header, preceded by the container's for a part, which alone does not say which
   * container it belongs to (`ADR-004/D2`).
   */
  protected shown(d: ElementDetail): string {
    const parent = d.parent ? d.related?.[d.parent] : undefined;
    const part = parent && this.format().partType(parent.type)?.id === d.type;
    return part ? `${parent.header}/${d.header}` : d.header;
  }

  /** How an element named in the detail is shown: its header (Requirement 3.1). */
  protected header(d: ElementDetail, id: string): string {
    return d.related?.[id]?.header ?? id;
  }

  /** The status, with the name and the colour of its tone. */
  protected status(d: ElementDetail): { label: string; color: string } | undefined {
    const s = this.format().status(d.status);
    return s ? { label: s.label, color: TONE_COLOR[s.tone] } : undefined;
  }

  /** The values of the attributes the format recognises, as shown in the node (`high priority`). */
  protected values(d: ElementDetail): string[] {
    return this.format().attributes.flatMap((a) => {
      const v = a.values.find((x) => x.id === d.values?.[a.id]);
      return v ? [v.short ?? v.label] : [];
    });
  }

  protected warning(w: ElementDetail['warnings'][number]): string {
    return warningText(w, this.t(), {}, this.description());
  }
}
