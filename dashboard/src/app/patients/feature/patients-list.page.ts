import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Observable } from 'rxjs';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { InstantPipe } from '../../shared/ui/instant.pipe';
import { provideSpanishPaginatorIntl } from '../../shared/utils/spanish-paginator-intl';
import { PatientsService } from '../data-access/patients.service';
import { PaginationMeta, Patient, PatientsPage } from '../utils/patient.model';
import { Invitation } from '../utils/invitation.model';
import { injectInvitePatient } from './inject-invite-patient';

const DEFAULT_LIMIT: number = 20;

@Component({
  selector: 'app-patients-list-page',
  imports: [
    InstantPipe,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatButtonModule,
  ],
  providers: [provideSpanishPaginatorIntl()],
  templateUrl: './patients-list.page.html',
  styleUrl: './patients-list.page.scss',
})
export class PatientsListPage implements OnInit {
  private readonly patientsService: PatientsService = inject(PatientsService);
  private readonly invitePatient: () => Observable<Invitation> = injectInvitePatient();
  private readonly router: Router = inject(Router);

  readonly isLoading: WritableSignal<boolean> = signal(false);
  readonly errorMessage: WritableSignal<string> = signal('');
  readonly patients: WritableSignal<Patient[]> = signal([]);
  readonly pagination: WritableSignal<PaginationMeta> = signal({
    page: 1,
    limit: DEFAULT_LIMIT,
    total: 0,
    total_pages: 0,
  });

  protected readonly displayedColumns: readonly string[] = [
    'full_name',
    'email',
    'phone',
    'activated_at',
  ];

  ngOnInit(): void {
    this.fetch(1, DEFAULT_LIMIT);
  }

  protected onPageChange(event: PageEvent): void {
    this.fetch(event.pageIndex + 1, event.pageSize);
  }

  protected openInviteDialog(): void {
    this.invitePatient().subscribe((): void => {
      void this.router.navigate(['/patients/invitations']);
    });
  }

  private fetch(page: number, limit: number): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.patientsService.listPatients(page, limit).subscribe({
      next: (response: PatientsPage): void => {
        this.patients.set(response.patients);
        this.pagination.set(response.pagination);
        this.isLoading.set(false);
      },
      error: (): void => {
        this.errorMessage.set('No se pudieron cargar los pacientes.');
        this.isLoading.set(false);
      },
    });
  }
}
