import Menu from "../../components/Menu";
import { Brand, Arrow } from "../../components/ui";
const map =
  "https://www.google.com/maps/search/?api=1&query=Carmen+752+Curic%C3%B3+Chile";
const contact = "https://wa.me/56963934735";
export default function Page() {
  return (
    <>
      <a className="skip-link" href="#carta">
        Saltar a la carta
      </a>
      <header className="header landing-header">
        <a href="#inicio" aria-label="Caffe Bigger, inicio">
          <Brand />
        </a>
        <nav aria-label="Navegación principal">
          <a href="#carta">La carta</a>
          <a href="#nosotros">Nosotros</a>
          <a href="#visitanos">Visítanos</a>
          <a href="/compras" className="staff-entry">
            Acceso del personal
          </a>
        </nav>
      </header>
      <main className="photo-landing">
        <section className="photo-hero" id="inicio">
          <div className="photo-hero-copy">
            <span className="eyebrow">BIGGER · COFFEE & SANDWICH · CURICÓ</span>
            <h1>
              Buen café.
              <br />
              Algo rico.
              <br />
              <em>Nos vemos aquí.</em>
            </h1>
            <p>
              Cafés, sándwiches, pastelería y opciones para tu almuerzo. Tu
              próxima pausa está en Carmen 752.
            </p>
            <a className="button primary" href="#carta">
              Conoce nuestra carta <Arrow />
            </a>
            <a
              className="landing-address"
              href={map}
              target="_blank"
              rel="noreferrer"
            >
              Carmen 752, Curicó ↗
            </a>
          </div>
          <div className="photo-hero-media">
            <img
              src="/menu/latte-photo.jpg"
              alt="Café latte servido en taza, imagen referencial de la carta"
              width="1254"
              height="1254"
              fetchPriority="high"
            />
            <span>CAFÉ & BUENOS MOMENTOS</span>
          </div>
        </section>
        <Menu />
        <section className="landing-story section-wrap" id="nosotros">
          <img
            src="/menu/italiano-photo.jpg"
            alt="Sándwich italiano, imagen referencial de la carta"
            loading="lazy"
            width="1254"
            height="1254"
          />
          <div>
            <span className="eyebrow">SOMOS BIGGER</span>
            <h2>
              Una pausa en
              <br />
              el centro de <em>Curicó.</em>
            </h2>
            <p>
              En Carmen 752 compartimos café, sándwiches y algo dulce para
              acompañar tu día. Puedes disfrutar en el local o pedir para
              llevar.
            </p>
            <p>
              Nuestra propuesta reúne una buena pausa y comida para distintos
              momentos: un café por la mañana, un sándwich o un almuerzo al
              paso.
            </p>
            <a
              className="text-link"
              href={contact}
              target="_blank"
              rel="noreferrer"
            >
              Conversa con el local ↗
            </a>
          </div>
        </section>
        <section className="landing-visit section-wrap" id="visitanos">
          <div>
            <span className="eyebrow">TE ESPERAMOS</span>
            <h2>
              Pasa por <em>Bigger.</em>
            </h2>
            <address>
              Carmen 752, Curicó
              <br />
              Región del Maule, Chile
            </address>
            <a
              className="button primary"
              href={map}
              target="_blank"
              rel="noreferrer"
            >
              Cómo llegar <Arrow />
            </a>
          </div>
          <div>
            <h3>Horarios</h3>
            <p>
              Lunes a viernes
              <br />
              <strong>08:00 a 18:00</strong>
            </p>
            <small>
              Horario referencial. Confirma con el local antes de visitarnos,
              especialmente en festivos.
            </small>
            <h3>Contacto</h3>
            <a href="tel:+56963934735">+56 9 6393 4735</a>
            <br />
            <a
              className="text-link"
              href={contact}
              target="_blank"
              rel="noreferrer"
            >
              Escríbenos por WhatsApp ↗
            </a>
          </div>
        </section>
        <section className="landing-careers section-wrap" id="trabaja">
          <span className="eyebrow">TRABAJA CON NOSOTROS</span>
          <h2>
            ¿Te gustaría ser
            <br />
            parte de <em>Bigger?</em>
          </h2>
          <p>
            Consulta directamente al local por oportunidades y cómo presentar tu
            currículum.
          </p>
          <a
            className="button primary"
            href={
              contact +
              "?text=" +
              encodeURIComponent(
                "Hola, quisiera consultar por oportunidades para trabajar en Bigger y cómo presentar mi currículum.",
              )
            }
            target="_blank"
            rel="noreferrer"
          >
            Consultar al equipo <Arrow />
          </a>
        </section>
      </main>
      <footer>
        <Brand light />
        <p>Coffee & Sandwich · Carmen 752, Curicó.</p>
        <a href="#inicio">Volver arriba ↑</a>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Caffe Bigger</span>
          <a href="/compras">Acceso privado del personal ↗</a>
        </div>
      </footer>
    </>
  );
}
