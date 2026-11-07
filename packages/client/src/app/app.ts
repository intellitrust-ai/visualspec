import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import type { HealthResponse } from '@visualspec/protocol';
import { Tag } from 'primeng/tag';

@Component({
  selector: 'app-root',
  imports: [Tag],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly http = inject(HttpClient);
  protected readonly version = signal<string | undefined>(undefined);
  protected readonly error = signal(false);

  constructor() {
    this.http.get<HealthResponse>('/api/health').subscribe({
      next: (h) => this.version.set(h.version),
      error: () => this.error.set(true),
    });
  }
}
