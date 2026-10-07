import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Casca da aplicação. As telas (login, seleção de empresa) entram na demanda 002. */
@Component({
  imports: [RouterOutlet],
  selector: 'mv-root',
  templateUrl: './app.html',
})
export class App {}
