/**
 * O Pégaso, redesenhado em vetor a partir da arte escolhida.
 * Cada parte é um desenho separado para se mexer sozinha. O movimento fica em movimento.css.
 */
/** De baixo para cima: três penas, duas orelhas e o corpo. */
export const PEGASO = [
  'M1011 725C1000 780 975 830 930 862C880 900 830 905 770 908C690 915 610 950 570 1012C573 955 580 895 592 842L663 839C690 810 720 795 770 785C850 765 940 755 1011 725Z',
  'M1087 487C1092 530 1088 565 1078 600C1055 670 995 703 915 718C840 733 780 742 732 772C705 790 682 813 663 839L585 878C592 828 604 772 626 708L723 685C780 655 870 620 950 578C1005 548 1050 520 1087 487Z',
  'M1086 202C1098 245 1104 285 1104 320C1104 400 1070 465 1000 510C925 560 860 565 800 600C765 620 742 655 723 685L603 788C622 690 662 588 720 515C770 455 830 428 900 385C975 335 1040 275 1086 202Z',
  'M305 327C325 333 345 348 359 364L385 430L320 420Z',
  'M359 285C395 295 428 325 450 365L440 400L359 400Z',
  'M327 1048C322 960 325 900 352 860C385 805 435 760 460 705C475 670 476 620 462 584C452 625 425 648 383 659C340 666 310 678 251 752Q247 756 240 756H205C180 754 168 740 168 718V668Q168 662 173 655L320 420L359 364C390 360 420 362 450 365C545 370 630 430 670 536C620 610 560 760 549 935L540 1048Z',
]
export type Humor = 'parada' | 'pensando' | 'falando'

export function Pegaso({ t = 40, humor = 'parada' }: { t?: number; humor?: Humor }) {
  return (
    <svg className="pegaso" data-humor={humor} width={t} height={t} viewBox="156 145 960 960" fill="currentColor" aria-hidden="true">
      <g className="pegaso-corpo">
        <g className="pegaso-asa">
          <path className="pena-3" d={PEGASO[0]} />
          <path className="pena-2" d={PEGASO[1]} />
          <path className="pena-1" d={PEGASO[2]} />
        </g>
        <path className="pegaso-orelha-1" d={PEGASO[3]} />
        <path className="pegaso-orelha-2" d={PEGASO[4]} />
        <path d={PEGASO[5]} />
      </g>
    </svg>
  )
}
