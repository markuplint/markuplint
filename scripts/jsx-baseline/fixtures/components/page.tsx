// A page whose markup is wrong only when it is known what its components render
import type { OnlyType } from './Button';

import { lazy, memo } from 'react';
import { Installed } from 'not-installed';

import { Button as Renamed, InBoth, LinkButton, Merged, Missing, OnlyInA, OnlyInB, Values } from './barrel';
import Button from './Button';
import Card from './Card.vue';
import { ConditionalHook, Mapped, Nested, Signal } from './control-flow';
import { CycleA, EndA } from './cycle-a';
import Item from './Item.svelte';
import OtherButton from '@/nested/Button';
import * as Props from './props';
import { Forwarded, Literal, Polymorphic, Rest, Slots, WithDefault } from './props';
import { FromVariable, OtherTagInBranches, SameTagInBranches } from './values';
import {
	ByHelper,
	Forward,
	InProvider,
	InWrapper,
	OfComponent,
	Rendered,
	Styled,
	StyledAgain,
	Wrapped,
} from './wrappers';

const Lazy = lazy(() => import('./nested/Button'));
const Memo = memo(Button);
const Local = () => <button>local</button>;

export default function Page({ items, only }: { items: string[]; only: OnlyType }) {
	return (
		<main>
			<Button>
				<button>in a button</button>
			</Button>
			<OtherButton href="#a">
				<Button>in a link</Button>
			</OtherButton>
			<Renamed role="heading" />
			<LinkButton href="#a">
				<a href="#b">in a link</a>
			</LinkButton>
			<Lazy href="#a">
				<LinkButton href="#b">in a link</LinkButton>
			</Lazy>
			<Memo aria-checked="true" />
			<Local />
			<ul>
				<Button>not an item</Button>
				<Item label="a">
					<li>in an item</li>
				</Item>
				{items.map(item => (
					<Mapped key={item} />
				))}
			</ul>
			<p>
				<Card title="a" />
				<Slots icon={<Button />} title={<h1>a</h1>}>
					<Rendered a="b" />
				</Slots>
				<OnlyInA />
				<OnlyInB />
				<InBoth />
				<Missing />
				<Installed />
				<CycleA />
				<EndA />
			</p>
			<Forwarded label="a">
				<Rest label="b" />
			</Forwarded>
			<Merged label="" aria-label="c" />
			<Props.RestAfter label="a" href="a b" title="c" />
			<Values.Switch v="a" />
			<Values.Unknown />
			<Polymorphic href="#a">
				<Polymorphic as="button">a</Polymorphic>
			</Polymorphic>
			<Polymorphic as={only.a} />
			<Literal type="radio" />
			<WithDefault type="nothing" name="" />
			<FromVariable />
			<SameTagInBranches x />
			<OtherTagInBranches link="#a" />
			<ByHelper x="a" />
			<Forward type="email" list="none" />
			<InProvider>
				<main>twice</main>
			</InProvider>
			<InWrapper />
			<OfComponent label="a" tabIndex={1} />
			<Styled>
				<StyledAgain />
			</Styled>
			<Wrapped />
			<ConditionalHook />
			<Nested />
			<Signal />
			<img src="a.png" {...only} />
			<div class="a" className="b" id="same" />
			<div id="same" for="same" />
			<label htmlFor="none">a</label>
		</main>
	);
}
