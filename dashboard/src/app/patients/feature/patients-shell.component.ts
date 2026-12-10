import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { openInviteDialog } from './invite-patient-dialog.component';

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
  private readonly dialog: MatDialog = inject(MatDialog);
  private readonly router: Router = inject(Router);

  protected openInviteDialog(): void {
    openInviteDialog(this.dialog).subscribe((): void => {
      void this.router.navigate(['/patients/invitations']);
    });
  }
}
