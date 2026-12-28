# Paquetes de Master Fútbol

Paquetes de datos para el juego [Master Fútbol](https://zkeleo.github.io/master-futbol/). El juego los baja con un toque al empezar una partida.

- `sudamerica.json`: el paquete que baja el juego. Las ligas y copas de los diez países de Conmebol, con escudos, estadios e historia de cada club.
- `paquetes.json`: la lista que lee el juego (nombre, peso y cantidad de clubes).
- `trofeos.json`: el trofeo de cada liga y copa, todos dibujos: 168 propios y 59 libres de Wikimedia Commons. Autores y licencias en `TROFEOS.md`.
- `para-armar.json`: copia de trabajo para la página que baja los escudos que faltan. No se usa en el juego.

Datos: Wikipedia (CC BY-SA 4.0), temporada 2026. Partidos, goles y puestos de los jugadores completados con datos de Transfermarkt, a través de [salimt/football-datasets](https://github.com/salimt/football-datasets) y [dcaribou/transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets), con [eatpizzanot/soccer-dataset](https://huggingface.co/datasets/eatpizzanot/soccer-dataset) (API-Football, CC-BY 4.0) y con FBref, BeSoccer y zerozero para Uruguay. Puestos de Primera de Uruguay: Promiedos/365Scores y SoccerWiki. Donde la fuente no trae los goles, son una estimación por puesto.

Los nombres y escudos pertenecen a sus clubes. Este repositorio es un proyecto de aficionados, sin relación con los clubes ni con las federaciones.

Puestos exactos (v58): se combinan los planteles públicos de FotMob, Transfermarkt (los de arriba y los pases de [eordo/transfermarkt-data](https://github.com/eordo/transfermarkt-data) y [Joao1531/south-american-transfers-analysis](https://github.com/Joao1531/south-american-transfers-analysis)), el lugar en que cada uno fue titular desde 2023 (API-Football), EA FC 15 a 27 y Football Manager 2020 a 2023 (bases abiertas de Kaggle y Hugging Face). Los años de nacimiento que faltaban en el origen se corrigieron con FotMob y Transfermarkt.
