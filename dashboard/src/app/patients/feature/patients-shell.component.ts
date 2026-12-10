import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Observable } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Invitation } from '../utils/invitation.model';
import { injectInvitePatient } from './inject-invite-patient';

@Component({
  selector: 'app-patients-shell',
  imports: [
    MatTabsModule,
    MatButtonModule,
    MatIconModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './patients-shell.component.html',
  styleUrl: './patients-shell.component.scss',
})
export class PatientsShellComponent {
  private readonly invitePatient: () => Observable<Invitation> = injectInvitePatient();
  private readonly router: Router = inject(Router);

  protected openInviteDialog(): void {
    this.invitePatient().subscribe((): void => {
      void this.router.navigate(['/patients/invitations']);
    });
  }
}
